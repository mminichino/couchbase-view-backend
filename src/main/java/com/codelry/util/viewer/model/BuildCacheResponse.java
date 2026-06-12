package com.codelry.util.viewer.model;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;

public record BuildCacheResponse(
        long documentsCopied,
        List<String> indexedFields,
        PerformanceMetrics metrics
) {
}
