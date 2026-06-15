package com.codelry.util.viewer.model;

import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;

/**
 * A single newline-delimited JSON (NDJSON) message emitted by the document
 * streaming endpoint. A stream consists of one {@code meta} message, followed by
 * any number of {@code doc} messages, terminated by a single {@code end} message.
 * Null fields are omitted from the wire representation so each message carries
 * only the fields relevant to its {@code type}.
 */
@JsonInclude(JsonInclude.Include.NON_NULL)
public record DocumentStreamMessage(
        String type,
        Long total,
        List<String> indexedFields,
        String id,
        JsonNode document,
        Long streamed,
        PerformanceMetrics metrics
) {

    public static DocumentStreamMessage meta(long total, List<String> indexedFields) {
        return new DocumentStreamMessage("meta", total, indexedFields, null, null, null, null);
    }

    public static DocumentStreamMessage doc(String id, JsonNode document) {
        return new DocumentStreamMessage("doc", null, null, id, document, null, null);
    }

    public static DocumentStreamMessage end(long streamed, PerformanceMetrics metrics) {
        return new DocumentStreamMessage("end", null, null, null, null, streamed, metrics);
    }
}
