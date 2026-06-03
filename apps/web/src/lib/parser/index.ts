/**
 * Parser Module Index
 * 
 * Single entry point for all AST parsing operations.
 * Import from '@/lib/parser' for clean access to all parser utilities.
 * 
 * @module src/lib/parser
 */

// ============================================================================
// OID Operations
// ============================================================================
export {
    OID_ATTRIBUTE,
    generateOid,
    injectOids,
    hasOids,
    removeOids,
    extractOid,
} from './oid';

// ============================================================================
// OID Mapping
// ============================================================================
export {
    buildOidMapping,
    findOidAtLine,
    getChildOids,
    getAncestorOids,
    type OidMapping,
} from './mapping';

// ============================================================================
// Pathfinder Metadata (new-style filePath:line:col)
// ============================================================================
export {
    parseMetadata,
    serializeMetadata,
    isPathfinderMetadata,
    type SourceLocation,
} from './metadata';

// ============================================================================
// Code Transformation
// ============================================================================
export {
    transformCode,
    getClassName,
    getInlineStyles,
    getElementJsx,
    getElementPosition,
} from './transform';

// ============================================================================
// Error Classes
// ============================================================================
export {
    ParserError,
    OIDError,
    TransformError,
    isParserError,
    isOIDError,
    formatError,
} from './errors';
