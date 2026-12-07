import { useState } from 'react';
import {
  Dropzone, FloatingLabelInput, FloatingLabelSelect, Heading, Icon, ImageCropField, Text, icons, size, space,
} from '@scalar/design-system';
import type { ScreenProps } from '../../types.js';
import { firm } from '../../data/fixtures.js';
import { FirmSettingsFrame, TwoColumn, touch, useTabEditor, type FirmSettingsEditor } from './FirmSettingsFrame.js';
import { countries, firmProfile } from './data.js';

/** A logo slot: ImageCropField preview + zoom + remove, with a Dropzone to upload when empty. */
function LogoSlot({ title, shape, guidance, ed }: { title: string; shape: 'square' | 'wide'; guidance: string; ed: FirmSettingsEditor }) {
  const [src, setSrc] = useState<string | undefined>();
  const [zoom, setZoom] = useState(1.2);
  return (
    <section style={{ display: 'flex', flexDirection: 'column', gap: space.s }}>
      {src ? (
        <ImageCropField
          label={title}
          shape={shape}
          src={src}
          alt={`${firm.name} ${title.toLowerCase()}`}
          zoom={zoom}
          onZoomChange={setZoom}
          zoomMin={1}
          zoomMax={3}
          zoomStep={0.1}
          onRemove={() => setSrc(undefined)}
          removeLabel={`Remove ${title.toLowerCase()}`}
          placeholderIcon={<Icon size="l" tone="secondary"><icons.AccountBalance /></Icon>}
        />
      ) : (
        <>
          <Heading level={3} step="m">{title}</Heading>
          <Text step="s" tone="secondary">{guidance}</Text>
          <Dropzone
            accept=".png,.jpg,.jpeg,.svg"
            hint="PNG, JPG or SVG · 5 MB max"
            onFiles={(files) => { const f = files[0]; if (f) { setSrc(URL.createObjectURL(f)); touch(ed); } }}
          />
        </>
      )}
    </section>
  );
}

const US_STATES = ['AL','AK','AZ','AR','CA','CO','CT','DE','DC','FL','GA','HI','ID','IL','IN','IA','KS','KY','LA','ME','MD','MA','MI','MN','MS','MO','MT','NE','NV','NH','NJ','NM','NY','NC','ND','OH','OK','OR','PA','RI','SC','SD','TN','TX','UT','VT','VA','WA','WV','WI','WY'];

/** 8017479790 → (801) 747-9790 for ten US digits; anything else is left as typed. */
const formatPhone = (v: string) => { const d = v.replace(/\D/g, ''); return d.length === 10 ? `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}` : v; };

export function FirmProfile(_: ScreenProps) {
  const ed = useTabEditor();
  const [country, setCountry] = useState(firmProfile.country);
  const [phone, setPhone] = useState(formatPhone(firmProfile.phone));
  const isUs = country === 'United States of America';
  return (
    <FirmSettingsFrame tab="profile" editor={ed}>
      <TwoColumn
        ratio="2fr 1fr"
        left={
          <>
            <Heading level={2} step="l">Firm Information</Heading>
            <FloatingLabelInput label="Name" defaultValue={firm.name} />
            <FloatingLabelInput label="Street Address" defaultValue={firmProfile.street} />
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: space.m }}>
              <FloatingLabelSelect label="Country" required value={country} onChange={(e) => setCountry(e.target.value)}>
                {countries.map((c) => <option key={c}>{c}</option>)}
              </FloatingLabelSelect>
              {isUs ? (
                <FloatingLabelSelect label="State" defaultValue={firmProfile.state}>
                  {US_STATES.map((st) => <option key={st}>{st}</option>)}
                </FloatingLabelSelect>
              ) : (
                <FloatingLabelInput label="State or region" />
              )}
              <FloatingLabelInput label={isUs ? 'Zip Code' : 'Postal code'} defaultValue={firmProfile.zip} inputMode={isUs ? 'numeric' : 'text'} />
            </div>
            <div style={{ height: size.control.l }} aria-hidden />
            <Heading level={2} step="l">Contact Information</Heading>
            <FloatingLabelInput label="Phone Number" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} onBlur={() => setPhone(formatPhone(phone))} />
            <FloatingLabelInput label="Website" type="url" defaultValue={firm.website} />
          </>
        }
        right={
          <>
            <LogoSlot ed={ed} title="Firm icon" shape="square" guidance="Square, at least 256 px. Shown beside your firm name in the navigation." />
            <LogoSlot ed={ed} title="Firm full logo" shape="wide" guidance="Wide, at least 600 px across. Shown on reports and sign-in." />
          </>
        }
      />
    </FirmSettingsFrame>
  );
}
