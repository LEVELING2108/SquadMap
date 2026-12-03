-- A host can hand a running trip to another member with an account, who is told by this alert.
ALTER TABLE alerts DROP CONSTRAINT alerts_kind_known;
ALTER TABLE alerts ADD CONSTRAINT alerts_kind_known
    CHECK (kind IN ('member_joined', 'member_left', 'ending_soon', 'trip_ended', 'host_given'));
