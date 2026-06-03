import { EditorStore } from './EditorStore';
import { CanvasStore } from './CanvasStore';
import { FileStore } from './FileStore';
import { ChatStore } from './ChatStore';
import { ProjectStore } from './ProjectStore';
import { ElementsManager } from './ElementsManager';
import { HistoryManager } from './HistoryManager';
import { CodeManager } from './CodeManager';
import { ActionManager } from './ActionManager';
import { VersionControlStore } from './VersionControlStore';

export class RootStore {
    editorStore: EditorStore;
    canvasStore: CanvasStore;
    fileStore: FileStore;
    chatStore: ChatStore;
    projectStore: ProjectStore;
    elementsManager: ElementsManager;
    historyManager: HistoryManager;
    codeManager: CodeManager;
    actionManager: ActionManager;
    versionControlStore: VersionControlStore;

    constructor() {
        this.editorStore = new EditorStore(this);
        this.canvasStore = new CanvasStore(this);
        this.fileStore = new FileStore(this);
        this.chatStore = new ChatStore(this);
        this.projectStore = new ProjectStore(this);
        this.elementsManager = new ElementsManager(this);
        this.historyManager = new HistoryManager(this);
        this.codeManager = new CodeManager(this);
        this.actionManager = new ActionManager(this);
        this.versionControlStore = new VersionControlStore(this);
    }
}

// Singleton instance for the app
let rootStore: RootStore | null = null;

export function getRootStore(): RootStore {
    if (!rootStore) {
        rootStore = new RootStore();
    }
    return rootStore;
}
