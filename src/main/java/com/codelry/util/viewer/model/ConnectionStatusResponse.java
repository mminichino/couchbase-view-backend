package com.codelry.util.viewer.model;

import com.codelry.util.viewer.config.CollectionLocation;

import java.time.Instant;

public record ConnectionStatusResponse(
        ConnectionState state,
        String connectionString,
        CollectionLocation dataCollection,
        CollectionLocation cacheCollection,
        Instant connectedAt,
        String message
) {

    public enum ConnectionState {
        DISCONNECTED,
        CONNECTING,
        CONNECTED,
        FAILED
    }

    public static ConnectionStatusResponse disconnected() {
        return new ConnectionStatusResponse(
                ConnectionState.DISCONNECTED,
                null,
                null,
                null,
                null,
                null
        );
    }

    public static ConnectionStatusResponse connecting(ConnectRequest request) {
        return new ConnectionStatusResponse(
                ConnectionState.CONNECTING,
                request.connectionString(),
                request.dataCollection(),
                request.cacheCollection(),
                null,
                "Connecting to Couchbase"
        );
    }

    public static ConnectionStatusResponse connected(ConnectRequest request, Instant connectedAt) {
        return new ConnectionStatusResponse(
                ConnectionState.CONNECTED,
                request.connectionString(),
                request.dataCollection(),
                request.cacheCollection(),
                connectedAt,
                "Connected"
        );
    }

    public static ConnectionStatusResponse failed(ConnectRequest request, String message) {
        return new ConnectionStatusResponse(
                ConnectionState.FAILED,
                request.connectionString(),
                request.dataCollection(),
                request.cacheCollection(),
                null,
                message
        );
    }
}
