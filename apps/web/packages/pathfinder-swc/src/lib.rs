use serde::Deserialize;
use swc_core::atoms::Atom;
use swc_core::common::SourceMapper;
use swc_core::ecma::ast::{
    IdentName, JSXAttr, JSXAttrName, JSXAttrOrSpread, JSXAttrValue,
    JSXElementName, JSXOpeningElement, Program, Str,
};
use swc_core::ecma::visit::{VisitMut, VisitMutWith};
use swc_core::plugin::{
    metadata::TransformPluginMetadataContextKind,
    plugin_transform,
    proxies::{PluginSourceMapProxy, TransformPluginProgramMetadata},
};

// ── Plugin config (from next.config.ts swcPlugins options) ──────────────────
//
// Passed as the second element of the swcPlugins tuple:
//   ['./.deverse/pathfinder-swc/plugin.wasm', { root: process.cwd() }]

#[derive(Deserialize, Default)]
struct PluginConfig {
    /// Project root for computing relative paths.
    root: Option<String>,
}

// ── Plugin entry point ───────────────────────────────────────────────────────

#[plugin_transform]
pub fn pathfinder_transform(
    mut program: Program,
    data: TransformPluginProgramMetadata,
) -> Program {
    // Parse options JSON passed from next.config.ts
    let config: PluginConfig = data
        .get_transform_plugin_config()
        .and_then(|json| serde_json::from_str(&json).ok())
        .unwrap_or_default();

    // Get absolute filename of the file being transformed
    let filename = data
        .get_context(&TransformPluginMetadataContextKind::Filename)
        .unwrap_or_default();

    // Skip node_modules entirely
    if filename.contains("node_modules") {
        return program;
    }

    // Only transform JSX/TSX files
    if !filename.ends_with(".jsx") && !filename.ends_with(".tsx") {
        return program;
    }

    // Get cwd — prefer plugin options root, fall back to metadata Cwd
    let cwd = config
        .root
        .or_else(|| data.get_context(&TransformPluginMetadataContextKind::Cwd))
        .unwrap_or_default();

    let relative_path = make_relative(&filename, &cwd);

    let mut visitor = PathfinderVisitor {
        source_map: data.source_map,
        relative_path,
    };

    program.visit_mut_with(&mut visitor);
    program
}

// ── Visitor ──────────────────────────────────────────────────────────────────

pub struct PathfinderVisitor {
    pub source_map: PluginSourceMapProxy,
    pub relative_path: String,
}

impl VisitMut for PathfinderVisitor {
    fn visit_mut_jsx_opening_element(&mut self, node: &mut JSXOpeningElement) {
        // Depth-first: visit children before processing this node
        node.visit_mut_children_with(self);

        // Skip React.Fragment (<> and <React.Fragment>)
        if let JSXElementName::JSXMemberExpr(m) = &node.name {
            if m.prop.sym.as_ref() == "Fragment" {
                return;
            }
        }

        // Skip if data-dev-id already present
        // (backwards compat with old OID source files that already have the attribute)
        let has_oid = node.attrs.iter().any(|a| {
            matches!(
                a,
                JSXAttrOrSpread::JSXAttr(JSXAttr {
                    name: JSXAttrName::Ident(i),
                    ..
                }) if i.sym.as_ref() == "data-dev-id"
            )
        });
        if has_oid {
            return;
        }

        // Get line and column from source map.
        // loc.line is 1-indexed. loc.col is CharPos (0-indexed) — use .0 to get usize.
        let loc = self.source_map.lookup_char_pos(node.span.lo);
        let metadata = format!("{}:{}:{}", self.relative_path, loc.line, loc.col.0);

        let span = node.span;
        let attr_name: Atom = "data-dev-id".into();
        let attr_value: Atom = metadata.into();

        node.attrs.push(JSXAttrOrSpread::JSXAttr(JSXAttr {
            span,
            name: JSXAttrName::Ident(IdentName::new(attr_name, span)),
            value: Some(JSXAttrValue::Str(Str {
                span,
                value: attr_value.into(), // Atom → Wtf8Atom
                raw: None,
            })),
        }));
    }
}

// ── Helpers ──────────────────────────────────────────────────────────────────

/// Strip the cwd prefix from an absolute filename to get a project-relative path.
/// Always uses forward slashes (WASI runs on Unix paths regardless of host OS).
fn make_relative(filename: &str, cwd: &str) -> String {
    let f = filename.replace('\\', "/");
    let c = cwd.replace('\\', "/");
    let c = c.trim_end_matches('/');

    if let Some(rel) = f.strip_prefix(c) {
        rel.trim_start_matches('/').to_string()
    } else {
        f
    }
}

// ── Test-only visitor (no PluginSourceMapProxy) ───────────────────────────────
// Used in fixture tests where the Wasm host runtime is not available.
// Injects data-dev-id with line=0,col=0 so tests can check attribute structure.

#[cfg(test)]
pub struct PathfinderVisitorNull {
    pub relative_path: String,
}

#[cfg(test)]
impl VisitMut for PathfinderVisitorNull {
    fn visit_mut_jsx_opening_element(&mut self, node: &mut JSXOpeningElement) {
        node.visit_mut_children_with(self);

        if let JSXElementName::JSXMemberExpr(m) = &node.name {
            if m.prop.sym.as_ref() == "Fragment" {
                return;
            }
        }

        let has_oid = node.attrs.iter().any(|a| {
            matches!(
                a,
                JSXAttrOrSpread::JSXAttr(JSXAttr {
                    name: JSXAttrName::Ident(i),
                    ..
                }) if i.sym.as_ref() == "data-dev-id"
            )
        });
        if has_oid {
            return;
        }

        // Use 0:0 in tests — real positions come from PluginSourceMapProxy at runtime
        let metadata = format!("{}:0:0", self.relative_path);
        let span = node.span;
        let attr_name: Atom = "data-dev-id".into();
        let attr_value: Atom = metadata.into();

        node.attrs.push(JSXAttrOrSpread::JSXAttr(JSXAttr {
            span,
            name: JSXAttrName::Ident(IdentName::new(attr_name, span)),
            value: Some(JSXAttrValue::Str(Str {
                span,
                value: attr_value.into(),
                raw: None,
            })),
        }));
    }
}

// ── Tests ────────────────────────────────────────────────────────────────────

#[cfg(test)]
mod tests {
    use std::path::PathBuf;
    use swc_core::ecma::transforms::testing::test_fixture;
    use swc_core::ecma::visit::visit_mut_pass;
    extern crate testing;

    // Fixture test: runs the visitor on each tests/fixture/**/input.tsx
    // and diffs against the corresponding output.tsx.
    //
    // NOTE: PluginSourceMapProxy is not available in test context (it needs
    // the WASM host runtime). We test the attribute-injection logic only by
    // using a NullSourceMap that returns line=0, col=0 for all positions.
    // The actual line/col values are validated by the integration test in the
    // user sandbox once the plugin.wasm is loaded by Next.js.
    #[testing::fixture("tests/fixture/**/input.tsx")]
    fn fixture(input: PathBuf) {
        use swc_core::ecma::parser::{Syntax, TsSyntax};
        let output = input.with_file_name("output.tsx");
        test_fixture(
            Syntax::Typescript(TsSyntax { tsx: true, ..Default::default() }),
            &|_| {
                visit_mut_pass(super::PathfinderVisitorNull {
                    relative_path: "src/app/page.tsx".into(),
                })
            },
            &input,
            &output,
            Default::default(),
        );
    }
}
