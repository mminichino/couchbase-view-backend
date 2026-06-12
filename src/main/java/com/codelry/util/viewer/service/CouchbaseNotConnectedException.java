package com.codelry.util.viewer.service;

public class CouchbaseNotConnectedException extends IllegalStateException {

    public CouchbaseNotConnectedException() {
        super("Not connected to Couchbase. Call POST /api/connect first.");
    }
}
