import {
  useGetAthleteSettingsQuery,
  useUpdateAthleteSettingsMutation,
} from '@/api/athlete';
import {
  useCreateWatchPairingCodeMutation,
  useLiveCoachStatusQuery,
} from '@/api/live-coach';
import { LoadingScreen } from '@/components/loading-screen';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { m } from '@/paraglide/messages';
import { SettingsSection } from '@/views/dashboard/settings-view/settings-section';
import { useState } from 'react';
import { toast } from 'sonner';

interface P {
  athleteId: number;
}

/**
 * Athlete-only settings for live coaching on Apple Watch: explicit consent to
 * send live workout data to the coaching model, and a code to pair the watch.
 */
export function LiveCoachingSettingsCard({ athleteId }: P) {
  const { data: settings, isLoading } = useGetAthleteSettingsQuery(athleteId);
  const { data: status } = useLiveCoachStatusQuery();
  const updateMutation = useUpdateAthleteSettingsMutation(athleteId);
  const pairingMutation = useCreateWatchPairingCodeMutation();
  const [pairing, setPairing] = useState<{
    code: string;
    expiresAt: string;
  } | null>(null);

  if (isLoading) return <LoadingScreen />;

  const enabled = Boolean(settings?.liveCoachingConsentAt);

  const handleToggle = (checked: boolean) => {
    updateMutation.mutate({ liveCoachingEnabled: checked });
    if (!checked) setPairing(null);
  };

  const handleCreateCode = () => {
    pairingMutation.mutate(undefined, {
      onSuccess: (data) => setPairing(data),
      onError: () => toast.error(m.live_coaching_pairing_error()),
    });
  };

  return (
    <SettingsSection
      title={m.live_coaching_settings()}
      description={m.live_coaching_settings_description()}
    >
      <div className="space-y-6">
        <div className="flex items-center justify-between gap-4">
          <div className="space-y-0.5">
            <Label htmlFor="live-coaching-consent">
              {m.live_coaching_consent()}
            </Label>
            <p className="text-sm text-muted-foreground">
              {m.live_coaching_consent_description()}
            </p>
          </div>
          <Switch
            id="live-coaching-consent"
            checked={enabled}
            onCheckedChange={handleToggle}
            disabled={updateMutation.isPending}
          />
        </div>
        {status && !status.available && (
          <p className="text-sm text-muted-foreground">
            {m.live_coaching_unavailable()}
          </p>
        )}
        {enabled && (
          <div className="space-y-2">
            <Label>{m.live_coaching_pair_watch()}</Label>
            <p className="text-sm text-muted-foreground">
              {m.live_coaching_pair_watch_description()}
            </p>
            {pairing ? (
              <div className="space-y-1">
                <p className="font-mono text-3xl tracking-[0.4em]">
                  {pairing.code}
                </p>
                <p className="text-xs text-muted-foreground">
                  {m.live_coaching_code_expires({
                    time: new Date(pairing.expiresAt).toLocaleTimeString([], {
                      hour: '2-digit',
                      minute: '2-digit',
                    }),
                  })}
                </p>
              </div>
            ) : (
              <Button
                variant="outline"
                className="w-fit"
                onClick={handleCreateCode}
                isLoading={pairingMutation.isPending}
              >
                {m.live_coaching_show_code()}
              </Button>
            )}
          </div>
        )}
      </div>
    </SettingsSection>
  );
}
