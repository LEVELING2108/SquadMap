package com.squadmap.trip.dto;

import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/** @param memberId the trip member who runs the trip from now on; they need an account */
public record HandOverRequest(@NotNull(message = "Choose who runs the trip next.") UUID memberId) {
}
