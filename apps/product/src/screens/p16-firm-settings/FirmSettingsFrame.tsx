/**
 * Shared chrome for every Firm Settings tab: the Primary Menu (no area lit),
 * the "Firm Settings" page header with its seven section tabs, and the page
 * Save action. Each tab screen passes its body and, when a Figma state shows
 * one, a screen-level overlay.
 */
import type { ReactNode } from 'react';
import { Button, SaveState, color, elevation, radius, space } from '@scalar/design-system';
import { AppFrame, scrollBody } from '../../shell/AppFrame.js';
import { PageHeader, type PageTab } from '../../shell/PageHeader.js';
import { routes } from '../../routes.js';
import { useEditor, type Editor } from '../../domain/index.js';

export type FirmSettingsTab = 'profile' | 'sso' | 'scim' | 'dailyNav' | 'dailyNavCompanies' | 'scalarAi' | 'settings';

export const firmSettingsTabs: PageTab[] = [
  { key: 'profile', label: 'Firm Profile', to: routes.firmSettings.profile },
  { key: 'sso', label: 'Single Sign-On', to: routes.firmSettings.sso },
  { key: 'scim', label: 'SCIM', to: routes.firmSettings.scim },
  { key: 'dailyNav', label: 'Daily NAV Settings', to: routes.firmSettings.dailyNav },
  { key: 'dailyNavCompanies', label: 'Daily NAV Companies', to: routes.firmSettings.dailyNavCompanies },
  { key: 'scalarAi', label: 'Scalar AI', to: routes.firmSettings.scalarAi },
  { key: 'settings', label: 'Features', to: routes.firmSettings.settings },
];

/** Edits on a Firm Settings tab are tracked as a revision counter: the tab's fields are uncontrolled, so the frame only needs to know that something changed. */
export type FirmSettingsEditor = Editor<{ rev: number }>;

/** For edits that are not a native change event (a menu pick, an Add or Remove button): mark the tab dirty. */
export const touch = (editor: FirmSettingsEditor) => editor.update((c) => ({ ...c, rev: (c.rev ?? 0) + 1 }));

/** The tab's own editor, started clean, or dirty for a Figma frame drawn mid-edit. */
export const useTabEditor = (initiallyDirty = false): FirmSettingsEditor =>
  useEditor(() => ({ rev: 0 }), { initiallyDirty });

export function FirmSettingsFrame({ tab, children, overlay, editor }: {
  tab: FirmSettingsTab;
  children?: ReactNode;
  overlay?: ReactNode;
  /** The tab's editor; Save is off until it is dirty and the guard asks before leaving with unsaved edits. */
  editor: FirmSettingsEditor;
}) {
  const mark = () => touch(editor);
  return (
    <AppFrame area="settings" overlay={<>{overlay}{editor.guard.dialog}</>}>
      <PageHeader
        title="Firm Settings"
        tabs={firmSettingsTabs}
        current={tab}
        actions={
          <>
            {(editor.saveState === 'saving' || editor.saveState === 'saved') && <SaveState state={editor.saveState} />}
            <Button
              variant="primary"
              tone="positive"
              size="xs"
              disabled={!editor.dirty || editor.saveState === 'saving'}
              onClick={() => editor.save()}
            >
              Save
            </Button>
          </>
        }
      />
      <main style={{ ...scrollBody, padding: space.l, display: 'flex', flexDirection: 'column', gap: space.xl }} onChangeCapture={mark}>
        {children}
      </main>
    </AppFrame>
  );
}

/** A raised side panel (Service Provider Metadata, SCIM tokens, Version History). */
export function SidePanel({ children, label }: { children?: ReactNode; label: string }) {
  return (
    <section
      aria-label={label}
      style={{
        display: 'flex', flexDirection: 'column', gap: space.m, padding: space.xl,
        background: color.bg.surface, border: `1px solid ${color.stroke.subtle}`,
        borderRadius: radius.s, boxShadow: elevation.raised,
      }}
    >
      {children}
    </section>
  );
}

/** Two-column settings layout: a form column and a side panel column. */
export function TwoColumn({ left, right, ratio = '1fr 1fr' }: { left: ReactNode; right?: ReactNode; ratio?: string }) {
  return (
    <div style={{ display: 'grid', gridTemplateColumns: ratio, gap: space['3xl'], alignItems: 'start' }}>
      <div style={{ display: 'flex', flexDirection: 'column', gap: space.l, minWidth: 0, maxWidth: '40rem' }}>{left}</div>
      {right && <div style={{ display: 'flex', flexDirection: 'column', gap: space.l, minWidth: 0 }}>{right}</div>}
    </div>
  );
}

/** A horizontal rule between form sections. */
export function SectionRule() {
  return <hr style={{ border: 0, borderTop: `1px solid ${color.stroke.divider}`, margin: 0, width: '100%' }} />;
}

/**
 * Positions an open SelectMenu under its field. SelectMenu is a surface only;
 * the trigger owns placement, so each field wraps itself in `position: relative`
 * and drops this anchor after the control.
 */
export function MenuAnchor({ children, width = '100%' }: { children?: ReactNode; width?: string }) {
  return (
    <div style={{ position: 'absolute', top: '100%', left: 0, width, zIndex: 20, marginTop: space.xs }}>
      {children}
    </div>
  );
}
