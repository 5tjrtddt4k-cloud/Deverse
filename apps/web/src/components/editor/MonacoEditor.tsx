'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type * as monaco from 'monaco-editor';
import { observer } from 'mobx-react-lite';
import { useFileStore, useEditorStore, useProjectStore } from '@/stores';
import { useEditorEngine } from '@/stores/editor';
import { XMarkIcon } from '@heroicons/react/24/solid';
import { PhotoIcon, EllipsisHorizontalIcon } from '@heroicons/react/24/outline';
import Editor from '@monaco-editor/react';
import axiosInstance from '@/libs/axios';

const POLL_INTERVAL_MS = 3000; // Poll active file every 3 seconds

/**
 * Inline image preview shown when an image file is opened in a tab.
 * Loads the image via the authenticated asset serving endpoint.
 */
const ImagePreview = observer(({ filePath, projectId }: { filePath: string; projectId: string }) => {
    const [objectUrl, setObjectUrl] = useState<string | null>(null);
    const [error, setError] = useState(false);
    const [dimensions, setDimensions] = useState<{ w: number; h: number } | null>(null);

    useEffect(() => {
        let cancelled = false;

        // Extract filename from workspace path: /frontend/public/images/foo.png → foo.png
        const filename = filePath.split('/').pop() || '';
        if (!filename) { setError(true); return; }

        axiosInstance
            .get(`/api/projects/${projectId}/assets/files/${filename}`, { responseType: 'blob' })
            .then((res) => {
                if (cancelled) return;
                const url = URL.createObjectURL(res.data);
                setObjectUrl(url);
            })
            .catch(() => {
                if (!cancelled) setError(true);
            });

        return () => {
            cancelled = true;
            if (objectUrl) URL.revokeObjectURL(objectUrl);
        };
    }, [filePath, projectId]);

    const fileName = filePath.split('/').pop() || '';
    const fileExt = fileName.split('.').pop()?.toUpperCase() || '';

    return (
        <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#1e1e1e] overflow-auto p-8">
            {error ? (
                <div className="flex flex-col items-center gap-3 text-[#666]">
                    <PhotoIcon className="w-12 h-12" />
                    <p className="text-[13px]">Unable to load preview</p>
                    <p className="text-[11px] text-[#555]">{fileName}</p>
                </div>
            ) : !objectUrl ? (
                <div className="w-6 h-6 border-2 border-[#333] border-t-[#888] rounded-full animate-spin" />
            ) : (
                <div className="flex flex-col items-center gap-4 max-w-full max-h-full">
                    <img
                        src={objectUrl}
                        alt={fileName}
                        className="max-w-full max-h-[70vh] object-contain rounded-md border border-[#333] shadow-lg shadow-black/40"
                        style={{ background: 'repeating-conic-gradient(#2a2a2a 0% 25%, #222 0% 50%) 50% / 16px 16px' }}
                        onLoad={(e) => {
                            const img = e.currentTarget;
                            setDimensions({ w: img.naturalWidth, h: img.naturalHeight });
                        }}
                    />
                    <div className="flex items-center gap-3 text-[11px] text-[#666]">
                        <span className="px-1.5 py-0.5 rounded bg-[#2a2a2a] text-[#999] font-mono">{fileExt}</span>
                        <span>{fileName}</span>
                        {dimensions && <span>{dimensions.w} × {dimensions.h}</span>}
                    </div>
                </div>
            )}
        </div>
    );
});

const MonacoEditor = observer(() => {
    const fileStore = useFileStore();
    const editorStore = useEditorStore();
    const projectStore = useProjectStore();
    const engine = useEditorEngine();
    const projectId = projectStore.project?.id || null;
    const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);
    const editorRef = useRef<monaco.editor.IStandaloneCodeEditor | null>(null);
    // Tracks which file the editor is currently showing, to detect tab switches
    const lastFileRef = useRef<string | null>(null);
    // Debounce timer for auto-save
    const autoSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // Get file content from store (set by WebSocket)
    const openFileContent = fileStore.openFileContent;
    const activeLanguage = fileStore.openFileContent?.language ?? 'plaintext';
    const isLoading = fileStore.isLoading;
    const activeFile = fileStore.activeFile;

    // Shared save logic used by auto-save, Ctrl+S, and tab-switch save.
    // On error, dirty flag is intentionally NOT cleared — dot stays visible.
    const saveFile = useCallback(async (filePath: string) => {
        const content = fileStore.getFileContent(filePath);
        if (!content || !engine?.codeManager) return;
        try {
            const newContent = await engine.codeManager.saveFile(filePath, content.content);
            if (newContent !== content.content) {
                fileStore.updateFileContent(filePath, newContent);
            }
            fileStore.clearDirty(filePath);
        } catch (e) {
            console.error('❌ Auto-save failed:', filePath, e);
            // Keep dirty — dot stays on so user knows the save didn't land
        }
    }, [fileStore, engine]);

    // Debounced auto-save: resets on every keystroke, fires 1500ms after last change.
    const scheduleAutoSave = useCallback((filePath: string) => {
        if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        autoSaveTimerRef.current = setTimeout(() => {
            saveFile(filePath);
        }, 1500);
    }, [saveFile]);

    // Re-read a file from sandbox and update the store (shared helper)
    const refreshFileContent = useCallback(async (filePath: string) => {
        if (!engine.sandboxManager || engine.sandboxManager.status !== 'connected') return;
        // Skip binary files (images) — they can't be read as text via WebSocket
        const ext = filePath.substring(filePath.lastIndexOf('.')).toLowerCase();
        if (['.png','.jpg','.jpeg','.gif','.webp','.svg','.ico','.bmp','.avif'].includes(ext)) return;
        try {
            const content = await engine.sandboxManager.readFile(filePath);
            if (content) {
                const fileContent = typeof content === 'string' ? content : (content as any).content || '';
                const cached = fileStore.getFileContent(filePath);
                // Only update if content actually changed (avoids cursor jump)
                if (!cached || cached.content !== fileContent) {
                    fileStore.setFileContent({
                        path: filePath,
                        content: fileContent,
                        language: cached?.language || filePath.split('.').pop() || 'plaintext',
                    });
                }
            }
        } catch {
            // Silently ignore read errors
        }
    }, [engine.sandboxManager, fileStore]);

    // Listen for real-time file change notifications from SandboxManager WebSocket
    useEffect(() => {
        if (!engine.sandboxManager) return;

        const unsubscribe = engine.sandboxManager.onFileChanged((changedPath: string) => {
            // If the changed file is currently open, refresh its content
            if (fileStore.activeFile && changedPath === fileStore.activeFile) {
                refreshFileContent(changedPath);
            }
        });

        return unsubscribe;
    }, [engine.sandboxManager, fileStore, refreshFileContent]);

    // Fallback polling for active file (in case WebSocket events are missed)
    useEffect(() => {
        if (!activeFile || !engine.sandboxManager || engine.sandboxManager.status !== 'connected') {
            return;
        }

        if (pollRef.current) {
            clearInterval(pollRef.current);
        }

        pollRef.current = setInterval(() => {
            if (fileStore.activeFile) {
                refreshFileContent(fileStore.activeFile);
            }
        }, POLL_INTERVAL_MS);

        return () => {
            if (pollRef.current) {
                clearInterval(pollRef.current);
                pollRef.current = null;
            }
        };
    }, [activeFile, engine.sandboxManager, fileStore, refreshFileContent]);

    // Cancel pending auto-save on unmount to avoid setState-after-unmount errors
    useEffect(() => {
        return () => {
            if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
        };
    }, []);

    // Imperatively sync content into Monaco to avoid cursor resets.
    // We drive the editor directly instead of using the controlled `value` prop, which
    // calls editor.setValue() on every render and resets cursor to (0, 0).
    useEffect(() => {
        if (!editorRef.current || !openFileContent) return;

        const newContent = openFileContent.content;
        const currentContent = editorRef.current.getValue();

        // If editor already contains this content (user just typed it), do nothing.
        if (currentContent === newContent) return;

        const isFileSwitched = lastFileRef.current !== activeFile;
        lastFileRef.current = activeFile;

        if (isFileSwitched) {
            // New file tab opened — reset content and cursor to top (expected behaviour).
            editorRef.current.setValue(newContent);
            editorRef.current.setPosition({ lineNumber: 1, column: 1 });
            editorRef.current.setScrollTop(0);
        } else {
            // External update to the same file (non-dirty: agent or server sync).
            // Preserve the cursor and scroll position so the user isn't disrupted.
            const position = editorRef.current.getPosition();
            const scrollTop = editorRef.current.getScrollTop();
            editorRef.current.setValue(newContent);
            if (position) editorRef.current.setPosition(position);
            editorRef.current.setScrollTop(scrollTop);
        }
    }, [openFileContent, activeFile]);

    // Handle editor content change - ALL hooks must be before conditional return
    const handleEditorChange = useCallback((value: string | undefined) => {
        if (value !== undefined && fileStore.activeFile) {
            fileStore.updateFileContent(fileStore.activeFile, value);
            scheduleAutoSave(fileStore.activeFile);
        }
    }, [fileStore, scheduleAutoSave]);

    // Configure Monaco: disable validation + register custom theme
    const handleBeforeMount = useCallback((monaco: any) => {
        monaco.languages.typescript.typescriptDefaults.setDiagnosticsOptions({
            noSemanticValidation: true,
            noSyntaxValidation: true,
        });
        monaco.languages.typescript.javascriptDefaults.setDiagnosticsOptions({
            noSemanticValidation: true,
            noSyntaxValidation: true,
        });
        // Enable JSX so TSX/JSX files tokenize correctly
        monaco.languages.typescript.typescriptDefaults.setCompilerOptions({
            jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
            allowJs: true,
            allowNonTsExtensions: true,
        });
        monaco.languages.typescript.javascriptDefaults.setCompilerOptions({
            jsx: monaco.languages.typescript.JsxEmit.ReactJSX,
            allowJs: true,
            allowNonTsExtensions: true,
        });

        // VS Code Dark+ theme
        // Monaco monarch tokenizer appends language suffix (e.g. 'keyword.ts')
        // so we define rules both with and without suffix for all languages
        const langSuffixes = [
            '', '.ts', '.tsx', '.js', '.jsx',
            '.typescript', '.javascript',
            '.python',
            '.css', '.scss', '.html', '.json', '.md',
            '.yaml', '.xml', '.sql', '.shell',
            '.dockerfile', '.ini',
        ];
        const baseRules = [
            // Keywords: blue (const, let, var, function, class, import, export, new, typeof, etc.)
            { token: 'keyword', foreground: '569CD6' },
            // Control flow keywords: pink (if, else, for, while, return, switch, case, try, catch)
            { token: 'keyword.control', foreground: 'C586C0' },
            // Strings: orange-brown
            { token: 'string', foreground: 'CE9178' },
            { token: 'string.key.json', foreground: '9CDCFE' },
            { token: 'string.value.json', foreground: 'CE9178' },
            // Numbers: light green
            { token: 'number', foreground: 'B5CEA8' },
            // Comments: green italic
            { token: 'comment', foreground: '6A9955', fontStyle: 'italic' },
            // Types/interfaces: teal
            { token: 'type', foreground: '4EC9B0' },
            { token: 'type.identifier', foreground: '4EC9B0' },
            // Identifiers: light blue
            { token: 'identifier', foreground: '9CDCFE' },
            // Variables: light blue
            { token: 'variable', foreground: '9CDCFE' },
            { token: 'variable.predefined', foreground: '4FC1FF' },
            // Functions: yellow
            { token: 'function', foreground: 'DCDCAA' },
            // JSX / HTML tags: blue
            { token: 'tag', foreground: '569CD6' },
            { token: 'metatag', foreground: '569CD6' },
            { token: 'metatag.content', foreground: 'D4D4D4' },
            // HTML/JSX attributes: light blue
            { token: 'attribute.name', foreground: '9CDCFE' },
            { token: 'attribute.value', foreground: 'CE9178' },
            // Delimiters & brackets: gray
            { token: 'delimiter', foreground: 'D4D4D4' },
            { token: 'delimiter.bracket', foreground: 'D4D4D4' },
            { token: 'delimiter.parenthesis', foreground: 'D4D4D4' },
            { token: 'delimiter.square', foreground: 'D4D4D4' },
            { token: 'delimiter.angle', foreground: 'D4D4D4' },
            // Operators: gray
            { token: 'operator', foreground: 'D4D4D4' },
            // Constants: bright blue
            { token: 'constant', foreground: '4FC1FF' },
            // Regex: red
            { token: 'regexp', foreground: 'D16969' },
            // Python decorators: yellow
            { token: 'tag.decorator', foreground: 'DCDCAA' },
        ];

        // Expand rules with language suffixes so they match monarch tokens
        const rules: any[] = [];
        for (const rule of baseRules) {
            for (const suffix of langSuffixes) {
                rules.push({ ...rule, token: rule.token + suffix });
            }
        }

        monaco.editor.defineTheme('deverse-dark', {
            base: 'vs-dark',
            inherit: true,
            rules,
            colors: {
                'editor.background': '#1E1E1E',
                'editor.foreground': '#D4D4D4',
                'editorCursor.foreground': '#AEAFAD',
                'editor.lineHighlightBackground': '#2A2D2E',
                'editorLineNumber.foreground': '#858585',
                'editorLineNumber.activeForeground': '#C6C6C6',
                'editor.selectionBackground': '#264F78',
                'editor.inactiveSelectionBackground': '#3A3D41',
                'editorIndentGuide.background': '#404040',
                'editorIndentGuide.activeBackground': '#707070',
                'editorBracketMatch.background': '#0064001A',
                'editorBracketMatch.border': '#888888',
            },
        });
    }, []);

    // Handle editor mount: store ref, set initial content, register Ctrl+S
    const handleEditorMount = useCallback((editor: any, monaco: any) => {
        editorRef.current = editor;

        // Set initial file content imperatively on first mount.
        // (The editor starts with defaultValue="" so we must populate it here.)
        if (fileStore.openFileContent) {
            editor.setValue(fileStore.openFileContent.content);
            editor.setPosition({ lineNumber: 1, column: 1 });
        }
        lastFileRef.current = fileStore.activeFile;

        // Ctrl+S — cancel pending auto-save and save immediately
        editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.KeyS, async () => {
            const currentFile = fileStore.activeFile;
            if (!currentFile) return;
            // Cancel the debounce timer — we're saving right now
            if (autoSaveTimerRef.current) {
                clearTimeout(autoSaveTimerRef.current);
                autoSaveTimerRef.current = null;
            }
            await saveFile(currentFile);
            console.log('✅ File saved (Ctrl+S):', currentFile);
        });
    }, [fileStore, engine, saveFile]);

    // Map language to Monaco language ID
    const getMonacoLanguage = useCallback((lang: string): string => {
        const languageMap: Record<string, string> = {
            // Full language names (backend sends these via detect_language)
            'javascript': 'javascript',
            'typescript': 'typescript',
            'typescriptreact': 'typescript',   // Monaco has no 'typescriptreact', use 'typescript'
            'javascriptreact': 'javascript',   // Monaco has no 'javascriptreact', use 'javascript'
            'python': 'python',
            'json': 'json',
            'html': 'html',
            'css': 'css',
            'scss': 'scss',
            'markdown': 'markdown',
            'yaml': 'yaml',
            'xml': 'xml',
            'sql': 'sql',
            'shell': 'shell',
            'dockerfile': 'dockerfile',
            'ini': 'ini',
            // File extensions (FileExplorer sends extension from path.split('.').pop())
            'js': 'javascript',
            'mjs': 'javascript',
            'cjs': 'javascript',
            'jsx': 'javascript',
            'ts': 'typescript',
            'mts': 'typescript',
            'cts': 'typescript',
            'tsx': 'typescript',               // Monaco handles TSX under 'typescript'
            'py': 'python',
            'md': 'markdown',
            'yml': 'yaml',
            'sh': 'shell',
            'bash': 'shell',
            'toml': 'ini',
            'cfg': 'ini',
        };
        return languageMap[lang] || 'plaintext';
    }, []);

    // Compute offsets to avoid overlap with LeftPanel / RightPanel
    const leftOffset = editorStore.isLeftPanelOpen ? editorStore.leftPanelWidth : 0;
    const rightOffset = editorStore.isRightPanelOpen ? editorStore.rightPanelWidth : 0;

    // NOW we can do the conditional return - after all hooks
    if (editorStore.mode !== 'code') {
        return null;
    }

    return (
        <div
            className="absolute top-0 bottom-0 flex flex-col bg-[#1e1e1e] z-0"
            style={{ left: leftOffset, right: rightOffset }}
        >
            {/* Tabs */}
            <div className="flex items-center bg-[#252526] border-b border-[#1e1e1e]">
                {/* Scrollable tab list */}
                <div className="flex-1 flex items-center overflow-x-auto scrollbar-thin min-w-0">
                    {fileStore.openFiles.map((filePath) => {
                        const fileName = filePath.split('/').pop();
                        const isActive = fileStore.activeFile === filePath;
                        const isDirty = fileStore.dirtyFiles.has(filePath);

                        return (
                            <div
                                key={filePath}
                                onClick={() => {
                                    if (fileStore.activeFile && fileStore.activeFile !== filePath && fileStore.dirtyFiles.has(fileStore.activeFile)) {
                                        if (autoSaveTimerRef.current) {
                                            clearTimeout(autoSaveTimerRef.current);
                                            autoSaveTimerRef.current = null;
                                        }
                                        saveFile(fileStore.activeFile);
                                    }
                                    fileStore.setActiveFile(filePath);
                                }}
                                className={`flex items-center gap-1 px-2.5 py-1 cursor-pointer border-r border-[#1e1e1e] shrink-0 group/tab ${isActive
                                    ? 'bg-[#1e1e1e] text-white'
                                    : 'text-[#888] hover:bg-[#2d2d2d]'
                                    }`}
                            >
                                {isDirty && (
                                    <span className="w-1.5 h-1.5 rounded-full bg-orange-400 animate-pulse flex-shrink-0" />
                                )}
                                <span className="text-[11px] leading-none">{fileName}</span>
                                <button
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        fileStore.closeFile(filePath);
                                    }}
                                    className="p-0.5 rounded opacity-0 group-hover/tab:opacity-100 hover:bg-[#3d3d3d] transition-opacity"
                                >
                                    <XMarkIcon className="w-3 h-3" />
                                </button>
                            </div>
                        );
                    })}
                </div>

                {/* Tab actions */}
                {fileStore.openFiles.length > 1 && (
                    <div className="flex items-center shrink-0 border-l border-[#1e1e1e] relative group/menu">
                        <button
                            className="px-2 py-1 text-[#666] hover:text-white transition-colors"
                            title="Tab actions"
                        >
                            <EllipsisHorizontalIcon className="w-4 h-4" />
                        </button>
                        {/* Dropdown */}
                        <div className="absolute right-0 top-full mt-px z-50 hidden group-hover/menu:block">
                            <div className="bg-[#252526] border border-[#3a3a3a] rounded shadow-xl shadow-black/50 py-1 min-w-[160px]">
                                <button
                                    onClick={() => fileStore.closeSavedFiles()}
                                    className="w-full text-left px-3 py-1.5 text-[11px] text-[#ccc] hover:bg-[#094771] transition-colors"
                                >
                                    Close Saved
                                </button>
                                <button
                                    onClick={() => fileStore.closeAllFiles()}
                                    className="w-full text-left px-3 py-1.5 text-[11px] text-[#ccc] hover:bg-[#094771] transition-colors"
                                >
                                    Close All
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* Editor Area */}
            <div className="flex-1 relative">
                {activeFile ? (
                    isLoading ? (
                        <div className="absolute inset-0 flex items-center justify-center">
                            <div className="text-[#888] text-[14px]">Loading...</div>
                        </div>
                    ) : activeLanguage === 'image' && projectId ? (
                        <ImagePreview filePath={activeFile} projectId={projectId} />
                    ) : (
                        <Editor
                            height="100%"
                            language={getMonacoLanguage(activeLanguage)}
                            defaultValue=""
                            onChange={handleEditorChange}
                            beforeMount={handleBeforeMount}
                            onMount={handleEditorMount}
                            theme="deverse-dark"
                            options={{
                                fontSize: 13,
                                fontFamily: "'Fira Code', 'Cascadia Code', Consolas, monospace",
                                fontLigatures: true,
                                minimap: { enabled: true },
                                scrollBeyondLastLine: false,
                                automaticLayout: true,
                                tabSize: 4,
                                wordWrap: 'off',
                                lineNumbers: 'on',
                                renderWhitespace: 'selection',
                                cursorBlinking: 'smooth',
                                smoothScrolling: true,
                                'semanticHighlighting.enabled': true,
                                padding: { top: 10, bottom: 10 },
                            }}
                        />
                    )
                ) : (
                    <div className="absolute inset-0 flex items-center justify-center">
                        <div className="text-center">
                            <p className="text-[#888] text-[14px]">No file open</p>
                            <p className="text-[#555] text-[12px] mt-1">
                                Select a file from the explorer to start editing
                            </p>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
});

export default MonacoEditor;
