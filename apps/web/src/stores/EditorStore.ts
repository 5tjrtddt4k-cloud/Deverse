import { makeAutoObservable } from 'mobx';
import { makePersistable } from 'mobx-persist-store';
import type { EditorMode, SidebarSelection, RightPanelMode, BottomPanelTab } from '@/types/editor';
import type { RootStore } from './RootStore';

export class EditorStore {
    rootStore: RootStore;

    // Mode state
    mode: EditorMode = 'design';

    // Sidebar selection (null = left panel closed)
    sidebarSelection: SidebarSelection | null = 'layers';

    // Right panel mode (null = right panel closed)
    rightPanelMode: RightPanelMode | null = 'chat';

    // Bottom panel (terminal / logs)
    bottomPanelOpen: boolean = false;
    bottomPanelTab: BottomPanelTab = 'backend';
    bottomPanelHeight: number = 200;

    // Panel widths (persisted)
    leftPanelWidth: number = 260;
    rightPanelWidth: number = 350;

    constructor(rootStore: RootStore) {
        this.rootStore = rootStore;
        makeAutoObservable(this);

        if (typeof window !== 'undefined') {
            makePersistable(this, {
                name: 'EditorStore',
                properties: ['mode', 'sidebarSelection', 'rightPanelMode', 'leftPanelWidth', 'rightPanelWidth', 'bottomPanelOpen', 'bottomPanelHeight'],
                storage: window.localStorage,
            });
        }
    }

    // Computed getters
    get isLeftPanelOpen(): boolean {
        return this.sidebarSelection !== null;
    }

    get isRightPanelOpen(): boolean {
        return this.rightPanelMode !== null;
    }

    // Actions
    setMode(mode: EditorMode) {
        this.mode = mode;
        // If switching to code mode, also update sidebar
        if (mode === 'code') {
            this.sidebarSelection = 'code';
        }
    }

    setSidebarSelection(selection: SidebarSelection) {
        if (this.sidebarSelection === selection) {
            // Toggle: clicking active icon closes panel
            if (this.sidebarSelection === 'code') {
                this.mode = 'design';
            }
            this.sidebarSelection = null;
        } else {
            this.sidebarSelection = selection;
            // If selecting code from sidebar, switch to code mode
            if (selection === 'code') {
                this.mode = 'code';
            } else if (this.mode === 'code') {
                // If leaving code selection while in code mode, switch back to design
                this.mode = 'design';
            }
        }
    }

    setRightPanelMode(mode: RightPanelMode) {
        if (this.rightPanelMode === mode) {
            // Toggle: clicking active mode closes panel
            this.rightPanelMode = null;
        } else {
            this.rightPanelMode = mode;
        }
    }

    // Always opens (no toggle) — used for auto-show on element selection
    openRightPanel(mode: RightPanelMode) {
        this.rightPanelMode = mode;
    }

    toggleRightPanel() {
        if (this.rightPanelMode !== null) {
            this.rightPanelMode = null;
        } else {
            this.rightPanelMode = 'chat';
        }
    }

    setLeftPanelWidth(width: number) {
        this.leftPanelWidth = Math.max(180, Math.min(500, width));
    }

    setRightPanelWidth(width: number) {
        this.rightPanelWidth = Math.max(280, Math.min(600, width));
    }

    toggleBottomPanel() {
        this.bottomPanelOpen = !this.bottomPanelOpen;
    }

    setBottomPanelTab(tab: BottomPanelTab) {
        this.bottomPanelTab = tab;
    }

    setBottomPanelHeight(height: number) {
        this.bottomPanelHeight = Math.max(120, Math.min(500, height));
    }
}
