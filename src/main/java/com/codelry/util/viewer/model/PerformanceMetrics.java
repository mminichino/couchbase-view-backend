package com.codelry.util.viewer.model;

import java.util.LinkedHashMap;
import java.util.Map;

public record PerformanceMetrics(
        long totalDurationMs,
        Map<String, Long> operationDurationsMs
) {

    public static Builder builder() {
        return new Builder();
    }

    public static class Builder {
        private final Map<String, Long> operationDurationsMs = new LinkedHashMap<>();
        private long startNanos = System.nanoTime();

        public Builder record(String operation, long durationMs) {
            operationDurationsMs.put(operation, durationMs);
            return this;
        }

        public PerformanceMetrics build() {
            long totalDurationMs = (System.nanoTime() - startNanos) / 1_000_000;
            return new PerformanceMetrics(totalDurationMs, Map.copyOf(operationDurationsMs));
        }
    }
}
