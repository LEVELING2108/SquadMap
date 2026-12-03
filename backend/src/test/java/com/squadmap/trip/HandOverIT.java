package com.squadmap.trip;

import tools.jackson.databind.JsonNode;
import com.squadmap.IntegrationTest;
import com.squadmap.location.LiveClient;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.http.HttpEntity;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;

/** A host handing their running trip to a friend: who may, who can take it, and what everyone sees. */
class HandOverIT extends IntegrationTest {

    private static final long WAIT_MS = 3_000;

    @LocalServerPort
    private int port;

    private final List<LiveClient> clients = new ArrayList<>();

    private String priya;
    private String tripId;
    private String code;
    private String aman;
    private String amanMemberId;

    @BeforeEach
    void startATripWithAFriend() {
        priya = signUp("Priya", "priya@example.com");
        JsonNode trip = send(HttpMethod.POST, "/api/v1/trips", priya,
                Map.of("name", "Saturday at Phoenix", "shareHours", 2, "chatEnabled", true)).getBody();
        tripId = trip.get("id").asString();
        code = trip.get("code").asString();
        aman = signUp("Aman", "aman@example.com");
        amanMemberId = send(HttpMethod.POST, "/api/v1/join/" + code, aman, Map.of("shareLocation", false))
                .getBody().get("memberId").asString();
    }

    @AfterEach
    void closeClients() {
        clients.forEach(LiveClient::close);
    }

    @Test
    void theNewHostCanExtendAndEndAndTheOldHostCanLeave() {
        ResponseEntity<JsonNode> response = handOver(priya, amanMemberId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.OK);
        assertThat(response.getBody().get("role").asString()).isEqualTo("member");
        assertThat(trip(aman).get("role").asString()).isEqualTo("host");
        assertThat(send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/extend", priya, Map.of("minutes", 30))
                .getBody().get("code").asString()).isEqualTo("NOT_HOST");
        assertThat(send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/extend", aman, Map.of("minutes", 30))
                .getStatusCode()).isEqualTo(HttpStatus.OK);

        assertThat(send(HttpMethod.DELETE, "/api/v1/trips/" + tripId + "/members/me", priya, null)
                .getStatusCode()).isEqualTo(HttpStatus.NO_CONTENT);
        assertThat(send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/end", aman, null)
                .getBody().get("status").asString()).isEqualTo("ended");
    }

    @Test
    void theMembersListShowsTheNewHostAndWhoCouldHost() {
        String guestMemberId = joinAsGuest("Rohan").get("memberId").asString();
        handOver(priya, amanMemberId);

        Map<String, JsonNode> byId = new HashMap<>();
        send(HttpMethod.GET, "/api/v1/trips/" + tripId + "/members", aman, null).getBody()
                .forEach(member -> byId.put(member.get("memberId").asString(), member));

        assertThat(byId.get(amanMemberId).get("role").asString()).isEqualTo("host");
        assertThat(byId.get(amanMemberId).get("canHost").asBoolean()).isTrue();
        assertThat(byId.get(guestMemberId).get("canHost").asBoolean()).isFalse();
        assertThat(byId.values().stream().filter(m -> m.get("role").asString().equals("host"))).hasSize(1);
    }

    @Test
    void theNewHostIsAlertedWithWhoHandedItOver() {
        handOver(priya, amanMemberId);

        JsonNode newest = send(HttpMethod.GET, "/api/v1/me/alerts", aman, null).getBody().get("items").get(0);

        assertThat(newest.get("kind").asString()).isEqualTo("host_given");
        assertThat(newest.get("actorName").asString()).isEqualTo("Priya");
        assertThat(newest.get("tripName").asString()).isEqualTo("Saturday at Phoenix");
    }

    @Test
    void afterwardsTheNewHostHearsWhoLeaves() {
        handOver(priya, amanMemberId);
        send(HttpMethod.DELETE, "/api/v1/trips/" + tripId + "/members/me", priya, null);

        JsonNode newest = send(HttpMethod.GET, "/api/v1/me/alerts", aman, null).getBody().get("items").get(0);

        assertThat(newest.get("kind").asString()).isEqualTo("member_left");
        assertThat(newest.get("actorName").asString()).isEqualTo("Priya");
    }

    @Test
    void everyoneOnTheTripHearsWhoIsHostNow() throws Exception {
        LiveClient guest = LiveClient.connect(port, joinAsGuest("Rohan").get("accessToken").asString());
        clients.add(guest);
        guest.subscribe("/topic/trip." + tripId + ".events");
        Thread.sleep(200);

        handOver(priya, amanMemberId);

        JsonNode event = guest.next("/topic/trip." + tripId + ".events", WAIT_MS);
        assertThat(event.get("type").asString()).isEqualTo("HOST_CHANGED");
        assertThat(event.get("memberId").asString()).isEqualTo(amanMemberId);
        assertThat(event.get("displayName").asString()).isEqualTo("Aman");
    }

    @Test
    void onlyTheHostCanHandOver() {
        String rohan = signUp("Rohan", "rohan@example.com");
        send(HttpMethod.POST, "/api/v1/join/" + code, rohan, Map.of("shareLocation", false));
        String priyaMemberId = members(priya).get(0).get("memberId").asString();

        ResponseEntity<JsonNode> response = handOver(aman, priyaMemberId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.FORBIDDEN);
        assertThat(response.getBody().get("code").asString()).isEqualTo("NOT_HOST");
    }

    @Test
    void aGuestCannotTakeTheTrip() {
        String guestMemberId = joinAsGuest("Rohan").get("memberId").asString();

        ResponseEntity<JsonNode> response = handOver(priya, guestMemberId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.UNPROCESSABLE_CONTENT);
        assertThat(response.getBody().get("code").asString()).isEqualTo("CANNOT_HOST");
        assertThat(trip(priya).get("role").asString()).isEqualTo("host");
    }

    @Test
    void theHostCannotHandItToThemself() {
        String priyaMemberId = members(priya).get(0).get("memberId").asString();

        assertThat(handOver(priya, priyaMemberId).getBody().get("code").asString()).isEqualTo("CANNOT_HOST");
    }

    @Test
    void someoneWhoLeftOrWasNeverOnTheTripCannotTakeIt() {
        send(HttpMethod.DELETE, "/api/v1/trips/" + tripId + "/members/me", aman, null);

        assertThat(handOver(priya, amanMemberId).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
        assertThat(handOver(priya, UUID.randomUUID().toString()).getStatusCode()).isEqualTo(HttpStatus.NOT_FOUND);
    }

    @Test
    void someoneAlreadyRunningThreeTripsCannotTakeAFourth() {
        for (int i = 1; i <= 3; i++) {
            send(HttpMethod.POST, "/api/v1/trips", aman, Map.of("name", "Trip " + i, "shareHours", 1,
                    "chatEnabled", true));
        }

        ResponseEntity<JsonNode> response = handOver(priya, amanMemberId);

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.CONFLICT);
        assertThat(response.getBody().get("code").asString()).isEqualTo("TOO_MANY_TRIPS");
    }

    @Test
    void anEndedTripCannotBeHandedOver() {
        send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/end", priya, null);

        assertThat(handOver(priya, amanMemberId).getStatusCode()).isEqualTo(HttpStatus.GONE);
    }

    @Test
    void aMissingMemberIsAValidationError() {
        ResponseEntity<JsonNode> response = send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/host", priya,
                Map.of());

        assertThat(response.getStatusCode()).isEqualTo(HttpStatus.BAD_REQUEST);
    }

    private ResponseEntity<JsonNode> handOver(String token, String memberId) {
        return send(HttpMethod.POST, "/api/v1/trips/" + tripId + "/host", token, Map.of("memberId", memberId));
    }

    private JsonNode trip(String token) {
        return send(HttpMethod.GET, "/api/v1/trips/" + tripId, token, null).getBody();
    }

    private JsonNode members(String token) {
        return send(HttpMethod.GET, "/api/v1/trips/" + tripId + "/members", token, null).getBody();
    }

    private JsonNode joinAsGuest(String name) {
        return send(HttpMethod.POST, "/api/v1/join/" + code, null,
                Map.of("displayName", name, "shareLocation", false)).getBody();
    }

    private String signUp(String name, String email) {
        return post("/api/v1/auth/signup", Map.of("name", name, "email", email,
                "password", "correct horse battery", "acceptedTerms", true)).getBody().get("accessToken").asString();
    }

    private ResponseEntity<JsonNode> send(HttpMethod method, String path, String token, Object body) {
        HttpHeaders headers = new HttpHeaders();
        if (body != null) {
            headers.setContentType(MediaType.APPLICATION_JSON);
        }
        if (token != null) {
            headers.setBearerAuth(token);
        }
        return rest.exchange(path, method, new HttpEntity<>(body, headers), JsonNode.class);
    }
}
