package com.codelry.util.viewer.model;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.List;

public record PageResponse(
        int page,
        int pageSize,
        String sortField,
        boolean ascending,
        long totalDocuments,
        List<JsonNode> documents,
        PerformanceMetrics metrics
) {
}
