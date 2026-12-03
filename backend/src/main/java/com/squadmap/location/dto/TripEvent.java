package com.squadmap.location.dto;

import com.fasterxml.jackson.annotation.JsonInclude;

import java.time.Instant;
import java.util.UUID;

/**
 * Something that happened on the trip, sent on {@code /topic/trip.{id}.events}.
 *
 * @param type      what happened
 * @param memberId  who it is about, for member events
 * @param expiresAt the trip's new end time, for {@link Type#TRIP_EXTENDED}
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record TripEvent(Type type, UUID memberId, String displayName, String color, Instant expiresAt,
                        Instant at) {

    public enum Type {
        MEMBER_JOINED,
        MEMBER_LEFT,
        /** A member started sharing their location. */
        SHARING_STARTED,
        /** A member reached the destination: within 60 m of it for 20 seconds. */
        ARRIVED,
        /** A member paused sharing; friends keep seeing their last spot. */
        PAUSED,
        /** A paused member is sharing again. */
        RESUMED,
        /** Someone else runs the trip now; the event names the new host. */
        HOST_CHANGED,
        TRIP_EXTENDED,
        TRIP_ENDED
    }
}
