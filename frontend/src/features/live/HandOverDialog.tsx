import { useId, useState } from 'react';
import { Crown } from 'lucide-react';
import { Banner } from '../../components/ui/Banner';
import { Button } from '../../components/ui/Button';
import { Dialog } from '../../components/ui/Dialog';
import { Switch } from '../../components/ui/Switch';
import { describeFailure } from '../auth/formErrors';
import type { Trip } from '../trip/types';
import type { LiveMember } from './liveTypes';
import { useHandOver } from './tripActions';

type HandOverDialogProps = {
  open: boolean;
  tripId: string;
  /** Everyone else on the trip; only those with an account are offered. */
  friends: LiveMember[];
  onClose: () => void;
  /** The trip is theirs now; `leave` when the old host also chose to leave. */
  onHandedOver: (trip: Trip, leave: boolean) => void;
};

/**
 * Hand over host: the host picks a friend with an account to run the trip from now on, so they can leave
 * without ending it for everyone. Guests can't host, since they get no alerts, so they aren't offered.
 */
export function HandOverDialog({ open, tripId, friends, onClose, onHandedOver }: HandOverDialogProps) {
  const handOver = useHandOver(tripId);
  const name = useId();
  const candidates = friends.filter((friend) => friend.canHost);
  const [chosen, setChosen] = useState<string | null>(null);
  const [leave, setLeave] = useState(false);
  const pick = candidates.find((friend) => friend.memberId === chosen) ?? candidates[0];

  function close() {
    handOver.reset();
    setChosen(null);
    setLeave(false);
    onClose();
  }

  return (
    <Dialog open={open} onClose={close} labelledBy="hand-over-title" describedBy="hand-over-text">
      <span
        aria-hidden="true"
        className="mx-auto flex size-16 items-center justify-center rounded-[22px] bg-amber-bg text-amber"
      >
        <Crown className="size-8" />
      </span>
      <h2 id="hand-over-title" className="text-[22px] leading-7 font-heading tracking-[-0.3px]">
        Hand over the trip
      </h2>
      <p id="hand-over-text" className="text-[15px] leading-[21px] text-muted">
        {candidates.length > 0
          ? 'They can add time and end the trip. You stay on as a friend.'
          : "Nobody here can host yet. Friends need an account to host; guests can't."}
      </p>
      {candidates.length > 0 && pick && (
        <>
          <fieldset className="flex flex-col gap-1 text-left">
            <legend className="sr-only">New host</legend>
            {candidates.map((friend) => {
              const selected = friend.memberId === pick.memberId;
              return (
                <label
                  key={friend.memberId}
                  className={`flex min-h-14 cursor-pointer items-center gap-3 rounded-control px-3 has-focus-visible:outline-3 has-focus-visible:outline-offset-2 has-focus-visible:outline-blue ${
                    selected ? 'bg-tint' : ''
                  }`}
                >
                  <input
                    type="radio"
                    name={name}
                    value={friend.memberId}
                    checked={selected}
                    onChange={() => setChosen(friend.memberId)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className="flex size-10 flex-none items-center justify-center rounded-pill text-base font-extrabold text-on-person"
                    style={{ backgroundColor: friend.color }}
                  >
                    {friend.displayName.charAt(0).toUpperCase()}
                  </span>
                  <span className="min-w-0 flex-1 truncate text-base leading-[22px] font-bold">
                    {friend.displayName}
                  </span>
                  <span
                    aria-hidden="true"
                    className={`size-[22px] flex-none rounded-pill border-2 ${
                      selected ? 'border-[7px] border-blue-d' : 'border-line'
                    }`}
                  />
                </label>
              );
            })}
          </fieldset>
          <Switch
            label="Also leave the trip"
            description="Friends stop seeing you on the map"
            checked={leave}
            onChange={setLeave}
          />
          {handOver.isError && <Banner tone="error">{describeFailure(handOver.error)}</Banner>}
          <Button
            onClick={() =>
              handOver.mutate(pick.memberId, {
                onSuccess: (trip) => {
                  setChosen(null);
                  setLeave(false);
                  onHandedOver(trip, leave);
                },
              })
            }
            disabled={handOver.isPending}
          >
            {handOver.isPending
              ? 'Handing over…'
              : leave
                ? `Make ${pick.displayName} host and leave`
                : `Make ${pick.displayName} host`}
          </Button>
        </>
      )}
      <Button variant="glass" onClick={close}>
        {candidates.length > 0 ? 'Keep hosting' : 'Close'}
      </Button>
    </Dialog>
  );
}
