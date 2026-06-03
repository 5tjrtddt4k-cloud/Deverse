'use client';

import { ArrowRight, ArrowDown, ArrowLeft, ArrowUp, LayoutGrid } from 'lucide-react';
import { Section, LabelRow, NumericInput, PropSelect, SegBtns, GFn, SCFn } from './shared';

// ─── Justify content icons (custom — more descriptive than generic Lucide) ─────

const JustStart   = () => <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><rect x="0" y="0" width="1" height="12" rx=".5" fill="currentColor"/><rect x="2.5" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/><rect x="7" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/></svg>;
const JustCenter  = () => <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><rect x="6.5" y="0" width="1" height="12" rx=".5" fill="currentColor"/><rect x="1.5" y="1.5" width="4" height="9" rx="1" fill="currentColor" opacity=".6"/><rect x="8.5" y="1.5" width="4" height="9" rx="1" fill="currentColor" opacity=".6"/></svg>;
const JustEnd     = () => <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><rect x="13" y="0" width="1" height="12" rx=".5" fill="currentColor"/><rect x="4.5" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/><rect x="9" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/></svg>;
const JustBetween = () => <svg width="14" height="12" viewBox="0 0 14 12" fill="none"><rect x="0" y="0" width="1" height="12" rx=".5" fill="currentColor"/><rect x="13" y="0" width="1" height="12" rx=".5" fill="currentColor"/><rect x="2.5" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/><rect x="8.5" y="1.5" width="3" height="9" rx="1" fill="currentColor" opacity=".6"/></svg>;

// ─── Align items icons ──────────────────────────────────────────────────────────

const AlignStart   = () => <svg width="12" height="14" viewBox="0 0 12 14" fill="none"><rect x="0" y="0" width="12" height="1" rx=".5" fill="currentColor"/><rect x="1.5" y="2.5" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/><rect x="1.5" y="7" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/></svg>;
const AlignMiddle  = () => <svg width="12" height="14" viewBox="0 0 12 14" fill="none"><rect x="0" y="6.5" width="12" height="1" rx=".5" fill="currentColor"/><rect x="1.5" y="2.5" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/><rect x="1.5" y="8.5" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/></svg>;
const AlignEnd     = () => <svg width="12" height="14" viewBox="0 0 12 14" fill="none"><rect x="0" y="13" width="12" height="1" rx=".5" fill="currentColor"/><rect x="1.5" y="4" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/><rect x="1.5" y="8.5" width="9" height="3" rx="1" fill="currentColor" opacity=".6"/></svg>;
const AlignStretch = () => <svg width="12" height="14" viewBox="0 0 12 14" fill="none"><rect x="0" y="0" width="12" height="1" rx=".5" fill="currentColor"/><rect x="0" y="13" width="12" height="1" rx=".5" fill="currentColor"/><rect x="1.5" y="2.5" width="9" height="9" rx="1" fill="currentColor" opacity=".3"/></svg>;

// ─── Component ─────────────────────────────────────────────────────────────────

export const LayoutSection = ({ g, sc }: { g: GFn; sc: SCFn }) => {
    const display = g('display', 'block');
    const isFlex  = display === 'flex' || display === 'inline-flex';

    return (
        <Section title="Layout" icon={<LayoutGrid size={14} />} defaultOpen={isFlex}>
            <LabelRow label="Display">
                <PropSelect
                    value={display}
                    onChange={v => sc('display', v)}
                    options={[
                        { value: 'block',       label: 'Block'       },
                        { value: 'flex',        label: 'Flex'        },
                        { value: 'grid',        label: 'Grid'        },
                        { value: 'inline-flex', label: 'Inline Flex' },
                        { value: 'inline',      label: 'Inline'      },
                        { value: 'none',        label: 'None'        },
                    ]}
                />
            </LabelRow>
            {isFlex && (
                <>
                    <SegBtns
                        options={[
                            { value: 'row',            icon: <ArrowRight size={13} />, title: 'Row'            },
                            { value: 'column',         icon: <ArrowDown  size={13} />, title: 'Column'         },
                            { value: 'row-reverse',    icon: <ArrowLeft  size={13} />, title: 'Row Reverse'    },
                            { value: 'column-reverse', icon: <ArrowUp    size={13} />, title: 'Column Reverse' },
                        ]}
                        value={g('flexDirection', 'row')}
                        onChange={v => sc('flexDirection', v)}
                    />
                    <SegBtns
                        options={[
                            { value: 'flex-start',    icon: <JustStart />,   title: 'Start'         },
                            { value: 'center',        icon: <JustCenter />,  title: 'Center'        },
                            { value: 'flex-end',      icon: <JustEnd />,     title: 'End'           },
                            { value: 'space-between', icon: <JustBetween />, title: 'Space Between' },
                        ]}
                        value={g('justifyContent', 'flex-start')}
                        onChange={v => sc('justifyContent', v)}
                    />
                    <SegBtns
                        options={[
                            { value: 'flex-start', icon: <AlignStart />,   title: 'Start'   },
                            { value: 'center',     icon: <AlignMiddle />,  title: 'Center'  },
                            { value: 'flex-end',   icon: <AlignEnd />,     title: 'End'     },
                            { value: 'stretch',    icon: <AlignStretch />, title: 'Stretch' },
                        ]}
                        value={g('alignItems', 'flex-start')}
                        onChange={v => sc('alignItems', v)}
                    />
                    <LabelRow label="Gap">
                        <NumericInput value={g('gap', '')} onChange={v => sc('gap', v)} placeholder="0px" min={0} />
                    </LabelRow>
                </>
            )}
        </Section>
    );
};
