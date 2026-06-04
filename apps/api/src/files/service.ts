import { stat, readdir, readFile, mkdir, rm, rename } from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import {
  getWorkspacePath,
  isSafePath,
  shouldExclude,
  detectLanguage,
  normalizePath,
  atomicWrite,
  MAX_FILE_SIZE,
} from "./utils";

// Port of apps/files/services.py — sandboxed file operations within a project
// workspace. Error subclasses carry the `type` the WS error frame reports.

export class FileSystemError extends Error {
  readonly errorType: string = "file_error";
}
export class PathNotFoundError extends FileSystemError {
  override readonly errorType = "not_found";
}
export class PathNotSafeError extends FileSystemError {
  override readonly errorType = "forbidden";
}
export class FileTooLargeError extends FileSystemError {
  override readonly errorType = "too_large";
}

export interface FileNode {
  name: string;
  path: string;
  type: "file" | "directory";
  size?: number;
  language?: string;
  children?: FileNode[];
}

export class FileService {
  readonly workspacePath: string;

  constructor(public readonly projectId: string) {
    this.workspacePath = getWorkspacePath(projectId);
  }

  private resolvePath(relativePath: string): string {
    const normalized = normalizePath(relativePath);
    if (!normalized) return this.workspacePath;
    const full = path.join(this.workspacePath, normalized);
    if (!isSafePath(this.workspacePath, full)) {
      throw new PathNotSafeError(
        `Path '${relativePath}' is outside the workspace`,
      );
    }
    return full;
  }

  async listFiles(
    p = "",
    depth = 1,
    includeHidden = false,
  ): Promise<FileNode> {
    const absPath = this.resolvePath(p);
    if (!existsSync(absPath)) throw new PathNotFoundError(`Path '${p}' not found`);
    if (statSync(absPath).isFile()) return this.getFileInfo(absPath, p);
    return this.buildTree(absPath, p, depth, includeHidden);
  }

  private async buildTree(
    absPath: string,
    relPath: string,
    depth: number,
    includeHidden: boolean,
  ): Promise<FileNode> {
    const name = relPath ? path.basename(absPath) : "/";
    const result: FileNode = {
      name,
      path: relPath ? `/${relPath}` : "/",
      type: "directory",
    };
    if (depth <= 0) return result;

    let entries: string[];
    try {
      entries = (await readdir(absPath)).sort();
    } catch {
      return result;
    }

    const children: FileNode[] = [];
    for (const entry of entries) {
      if (shouldExclude(entry)) continue;
      if (entry.startsWith(".") && !includeHidden) continue;

      const entryPath = path.join(absPath, entry);
      const entryRel = relPath ? path.join(relPath, entry) : entry;
      const isDir = statSync(entryPath).isDirectory();
      children.push(
        isDir
          ? await this.buildTree(entryPath, entryRel, depth - 1, includeHidden)
          : this.getFileInfo(entryPath, entryRel),
      );
    }

    // Directories first, then files, alphabetically (matches Django).
    children.sort((a, b) => {
      const ad = a.type !== "directory" ? 1 : 0;
      const bd = b.type !== "directory" ? 1 : 0;
      if (ad !== bd) return ad - bd;
      return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
    });
    result.children = children;
    return result;
  }

  private getFileInfo(absPath: string, relPath: string): FileNode {
    const st = statSync(absPath);
    return {
      name: path.basename(absPath),
      path: `/${relPath}`,
      type: "file",
      size: st.size,
      language: detectLanguage(path.basename(absPath)),
    };
  }

  async readFile(p: string): Promise<{
    name: string;
    path: string;
    content: string;
    language: string;
    size: number;
  }> {
    const absPath = this.resolvePath(p);
    if (!existsSync(absPath)) throw new PathNotFoundError(`File '${p}' not found`);
    const st = await stat(absPath);
    if (st.isDirectory())
      throw new FileSystemError(`'${p}' is a directory, not a file`);
    if (st.size > MAX_FILE_SIZE) {
      throw new FileTooLargeError(
        `File is too large (${st.size} bytes). Maximum: ${MAX_FILE_SIZE} bytes`,
      );
    }
    let content: string;
    try {
      content = await readFile(absPath, "utf-8");
    } catch {
      throw new FileSystemError(`Cannot read binary file '${p}'`);
    }
    const name = path.basename(absPath);
    return {
      name,
      path: `/${normalizePath(p)}`,
      content,
      language: detectLanguage(name),
      size: st.size,
    };
  }

  async writeFile(p: string, content: string) {
    const absPath = this.resolvePath(p);
    await atomicWrite(absPath, content);
    return {
      name: path.basename(absPath),
      path: `/${normalizePath(p)}`,
      size: Buffer.byteLength(content, "utf-8"),
      success: true,
    };
  }

  async createItem(p: string, itemType: "file" | "directory" = "file") {
    const absPath = this.resolvePath(p);
    if (existsSync(absPath)) throw new FileSystemError(`'${p}' already exists`);
    if (itemType === "directory") {
      await mkdir(absPath, { recursive: true });
    } else {
      await atomicWrite(absPath, "");
    }
    return {
      name: path.basename(absPath),
      path: `/${normalizePath(p)}`,
      type: itemType,
      success: true,
    };
  }

  async deleteItem(p: string) {
    if (!p || p === "/" || p === ".") {
      throw new FileSystemError("Cannot delete the workspace root");
    }
    const absPath = this.resolvePath(p);
    if (!existsSync(absPath)) throw new PathNotFoundError(`'${p}' not found`);
    await rm(absPath, { recursive: true, force: true });
    return { path: `/${normalizePath(p)}`, success: true };
  }

  async renameItem(oldPath: string, newPath: string) {
    const oldAbs = this.resolvePath(oldPath);
    const newAbs = this.resolvePath(newPath);
    if (!existsSync(oldAbs)) throw new PathNotFoundError(`'${oldPath}' not found`);
    if (existsSync(newAbs)) throw new FileSystemError(`'${newPath}' already exists`);
    const newParent = path.dirname(newAbs);
    if (newParent && !existsSync(newParent)) {
      await mkdir(newParent, { recursive: true });
    }
    await rename(oldAbs, newAbs);
    return {
      old_path: `/${normalizePath(oldPath)}`,
      new_path: `/${normalizePath(newPath)}`,
      success: true,
    };
  }
}
