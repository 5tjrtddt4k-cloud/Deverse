/**
 * Parser Error Classes
 * 
 * Custom error types for parser operations with rich metadata
 * for user-friendly error messages.
 * 
 * @module src/lib/parser/errors
 */

/**
 * Error thrown when code parsing fails.
 * Includes line and column information for precise error location.
 */
export class ParserError extends Error {
    public readonly name = 'ParserError';

    constructor(
        message: string,
        public readonly lineNumber?: number,
        public readonly column?: number,
        public readonly filePath?: string
    ) {
        super(message);

        // Maintain proper stack trace in V8 environments
        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, ParserError);
        }
    }

    /**
     * Get a user-friendly error message with location info.
     */
    toUserMessage(): string {
        const location = this.lineNumber
            ? ` at line ${this.lineNumber}${this.column ? `:${this.column}` : ''}`
            : '';
        const file = this.filePath ? ` in ${this.filePath}` : '';
        return `${this.message}${location}${file}`;
    }

    /**
     * Create an error from a Babel parse error.
     */
    static fromBabelError(error: any, filePath?: string): ParserError {
        const message = error.message || 'Failed to parse code';
        const line = error.loc?.line;
        const column = error.loc?.column;

        // Clean up Babel error messages (they often include location already)
        const cleanMessage = message.replace(/\s*\(\d+:\d+\)\s*$/, '');

        return new ParserError(cleanMessage, line, column, filePath);
    }
}

/**
 * Error thrown when OID operations fail.
 */
export class OIDError extends Error {
    public readonly name = 'OIDError';

    constructor(
        message: string,
        public readonly oid?: string
    ) {
        super(message);

        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, OIDError);
        }
    }
}

/**
 * Error thrown when code transformation fails.
 */
export class TransformError extends Error {
    public readonly name = 'TransformError';

    constructor(
        message: string,
        public readonly operation?: string,
        public readonly targetOid?: string
    ) {
        super(message);

        if (Error.captureStackTrace) {
            Error.captureStackTrace(this, TransformError);
        }
    }
}

/**
 * Type guard to check if an error is a ParserError.
 */
export function isParserError(error: unknown): error is ParserError {
    return error instanceof ParserError ||
        (error instanceof Error && error.name === 'ParserError');
}

/**
 * Type guard to check if an error is an OIDError.
 */
export function isOIDError(error: unknown): error is OIDError {
    return error instanceof OIDError ||
        (error instanceof Error && error.name === 'OIDError');
}

/**
 * Format any error to a user-friendly string.
 */
export function formatError(error: unknown): string {
    if (error instanceof ParserError) {
        return error.toUserMessage();
    }
    if (error instanceof Error) {
        return error.message;
    }
    return String(error);
}
