/**
 * Type declarations for Babel packages.
 * 
 * Using permissive types for visitor handlers to allow the existing
 * inline type annotation pattern used throughout the parser modules.
 */

declare module '@babel/traverse' {
    import type * as t from '@babel/types';

    export interface NodePath<T = t.Node> {
        node: T;
        parent: t.Node;
        parentPath: NodePath | null;
        type: string;

        // Navigation
        get(key: string): NodePath | NodePath[];
        getSibling(key: string | number): NodePath;
        getNextSibling(): NodePath;
        getPrevSibling(): NodePath;
        getAllPrevSiblings(): NodePath[];
        getAllNextSiblings(): NodePath[];

        // Modification
        replaceWith(node: t.Node): void;
        replaceWithMultiple(nodes: t.Node[]): void;
        insertBefore(nodes: t.Node | t.Node[]): void;
        insertAfter(nodes: t.Node | t.Node[]): void;
        remove(): void;
        skip(): void;
        stop(): void;

        // Checks
        isJSXElement(): this is NodePath<t.JSXElement>;
        isJSXFragment(): this is NodePath<t.JSXFragment>;
        isJSXText(): this is NodePath<t.JSXText>;
        isJSXExpressionContainer(): this is NodePath<t.JSXExpressionContainer>;
        isStringLiteral(): this is NodePath<t.StringLiteral>;
        isIdentifier(): this is NodePath<t.Identifier>;

        // Location info
        get key(): string | number;
        get listKey(): string | null;
        get inList(): boolean;
        get container(): t.Node | t.Node[];
    }

    // Permissive visitor type - allows inline type annotations in handlers
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    export type Visitor<S = unknown> = Record<string, any>;

    export default function traverse<S = unknown>(
        ast: t.Node,
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        visitor: any,
        scope?: unknown,
        state?: S,
        parentPath?: NodePath
    ): void;
}

declare module '@babel/generator' {
    import type * as t from '@babel/types';

    export interface GeneratorOptions {
        retainLines?: boolean;
        retainFunctionParens?: boolean;
        comments?: boolean;
        compact?: boolean | 'auto';
        minified?: boolean;
        concise?: boolean;
        jsonCompatibleStrings?: boolean;
        sourceFileName?: string;
        sourceMaps?: boolean;
        auxiliaryCommentBefore?: string;
        auxiliaryCommentAfter?: string;
    }

    export interface GeneratorResult {
        code: string;
        map: object | null;
        rawMappings: object[] | null;
    }

    export default function generate(
        ast: t.Node,
        options?: GeneratorOptions,
        code?: string | { [filename: string]: string }
    ): GeneratorResult;
}
