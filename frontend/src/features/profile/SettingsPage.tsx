import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { ChevronRight } from 'lucide-react';
import { BackButton } from '../../components/ui/BackButton';
import { Banner } from '../../components/ui/Banner';
import { ChoiceRow } from '../../components/ui/ChoiceRow';
import type { Choice } from '../../components/ui/ChoiceSheet';
import { Segmented } from '../../components/ui/Segmented';
import { Switch } from '../../components/ui/Switch';
import { useTheme } from '../../lib/useTheme';
import { describeFailure } from '../auth/formErrors';
import { signOut } from '../auth/session';
import { SHARE_HOURS } from '../newTrip/tripDraft';
import {
  useSettings,
  useUpdateSettings,
  type DistanceUnit,
  type MapStyle,
  type TimeFormat,
} from './settingsApi';
import { THEME_OPTIONS } from './themeOptions';

const MAP_STYLES: readonly Choice<MapStyle>[] = [
  { value: 'streets', label: 'Streets', description: 'Roads and places' },
  { value: 'outdoors', label: 'Outdoors', description: 'Parks, trails and terrain' },
  { value: 'satellite', label: 'Satellite', description: 'Photos from above' },
];
const SHARE_TIMES: readonly Choice<(typeof SHARE_HOURS)[number]>[] = SHARE_HOURS.map((hours) => ({
  value: hours,
  label: `${hours} h`,
  spoken: hours === 1 ? '1 hour' : `${hours} hours`,
}));
const UNITS: readonly DistanceUnit[] = ['km', 'mi'];
const TIME_FORMATS: readonly TimeFormat[] = ['12h', '24h'];

function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = `settings-${title.toLowerCase()}`;
  return (
    <section aria-labelledby={id} className="flex flex-col gap-2">
      <h2 id={id} className="px-2 text-xs leading-4 font-bold tracking-[1.5px] text-muted">
        {title.toUpperCase()}
      </h2>
      <div className="glass-strong flex flex-col divide-y divide-line rounded-card px-4">{children}</div>
    </section>
  );
}

function Item({ children }: { children: ReactNode }) {
  return <div className="py-3.5">{children}</div>;
}

/** Preferences that follow the account to every device, and the app's look on this one. */
export function SettingsPage() {
  const navigate = useNavigate();
  const { settings, isPending } = useSettings();
  const update = useUpdateSettings();
  const { choice } = useTheme();
  const themeName = THEME_OPTIONS.find((option) => option.value === choice)?.label;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[600px] flex-col gap-5 bg-sand px-3 pt-3 pb-8">
      <header className="flex items-center gap-2">
        <BackButton fallback="/me" className="bg-transparent shadow-none" />
        <h1 className="text-[22px] leading-7 font-heading tracking-[-0.3px]">Settings</h1>
      </header>

      {update.isError && (
        <Banner tone="error">Your change wasn’t saved. {describeFailure(update.error)}</Banner>
      )}

      <div aria-busy={isPending} className="flex flex-col gap-5">
        <Section title="Appearance">
          <Link
            to="/me/appearance"
            aria-label={`Theme, ${themeName}`}
            className="flex min-h-[56px] items-center gap-3.5"
          >
            <span className="min-w-0 flex-1 text-base leading-[22px] font-bold text-ink">Theme</span>
            <span className="text-[15px] font-semibold text-muted">{themeName}</span>
            <ChevronRight aria-hidden="true" className="size-5 flex-none text-muted" />
          </Link>
        </Section>

        <Section title="Map">
          <ChoiceRow
            label="Map style"
            choices={MAP_STYLES}
            value={settings.mapStyle}
            onChange={(mapStyle) => update.mutate({ mapStyle })}
          />
          {settings.mapStyle === 'streets' && (
            <Item>
              <Switch
                label="Dark map"
                description="Easier on the eyes at night"
                checked={settings.darkMap}
                onChange={(darkMap) => update.mutate({ darkMap })}
              />
            </Item>
          )}
          <Segmented
            inline
            label="Distance unit"
            options={UNITS}
            value={settings.distanceUnit}
            onChange={(distanceUnit) => update.mutate({ distanceUnit })}
            format={(unit) => unit}
            describe={(unit) => (unit === 'km' ? 'Kilometres' : 'Miles')}
          />
        </Section>

        <Section title="Trips">
          <ChoiceRow
            label="Default sharing time"
            choices={SHARE_TIMES}
            value={settings.defaultShareHours}
            onChange={(defaultShareHours) => update.mutate({ defaultShareHours })}
          />
          <Item>
            <Switch
              label="Chat on by default"
              description="Whether friends can chat on a new trip"
              checked={settings.chatDefault}
              onChange={(chatDefault) => update.mutate({ chatDefault })}
            />
          </Item>
          <Item>
            <Switch
              label="Battery saver"
              description="Slower updates when your battery is low or the app is in the background"
              checked={settings.batterySaver}
              onChange={(batterySaver) => update.mutate({ batterySaver })}
            />
          </Item>
        </Section>

        <Section title="Display">
          <Item>
            <Switch
              label="Reduce animations"
              description="Turn off moving effects in the app"
              checked={settings.reduceMotion}
              onChange={(reduceMotion) => update.mutate({ reduceMotion })}
            />
          </Item>
          <Segmented
            inline
            label="Time format"
            options={TIME_FORMATS}
            value={settings.timeFormat}
            onChange={(timeFormat) => update.mutate({ timeFormat })}
            format={(format) => (format === '12h' ? '12 h' : '24 h')}
            describe={(format) => (format === '12h' ? '12-hour, like 9:30 PM' : '24-hour, like 21:30')}
          />
        </Section>

        <Section title="Notifications">
          <Link to="/me/alerts#push" className="flex min-h-[56px] items-center gap-4">
            <span className="min-w-0 flex-1">
              <span className="block text-base leading-[22px] font-bold text-ink">Push notifications</span>
              <span className="block text-[13px] leading-[18px] text-muted">
                Which alerts reach this device
              </span>
            </span>
            <ChevronRight aria-hidden="true" className="size-5 text-muted" />
          </Link>
        </Section>

        <Section title="Account">
          <Link to="/me/privacy" className="flex min-h-[56px] items-center gap-4">
            <span className="flex-1 text-base leading-[22px] font-bold text-ink">Privacy and data</span>
            <ChevronRight aria-hidden="true" className="size-5 text-muted" />
          </Link>
          <button
            type="button"
            onClick={async () => {
              await signOut();
              navigate('/', { replace: true });
            }}
            className="flex min-h-[56px] items-center text-left text-base font-bold text-red"
          >
            Log out
          </button>
        </Section>
      </div>

      <p className="text-center text-[13px] leading-[18px] text-muted">
        SquadMap 1.0 · Made for travel together
      </p>
    </main>
  );
}
