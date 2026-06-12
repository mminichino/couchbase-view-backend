package com.codelry.util.viewer.service;

import com.couchbase.client.java.json.JsonObject;

import java.util.Set;
import java.util.stream.Collectors;

final class FieldDiscovery {

    private FieldDiscovery() {
    }

    static Set<String> discoverFields(JsonObject document) {
        return document.getNames().stream()
                .filter(name -> isIndexableField(document, name))
                .collect(Collectors.toSet());
    }

    private static boolean isIndexableField(JsonObject document, String name) {
        if (name.startsWith("_")) {
            return false;
        }
        Object value = document.get(name);
        return value instanceof String
                || value instanceof Number
                || value instanceof Boolean;
    }
}
