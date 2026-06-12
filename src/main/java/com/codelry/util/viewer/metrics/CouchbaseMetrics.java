package com.codelry.util.viewer.metrics;

import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import org.springframework.stereotype.Component;
import reactor.core.publisher.Mono;

import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

@Component
public class CouchbaseMetrics {

    private final MeterRegistry registry;

    public CouchbaseMetrics(MeterRegistry registry) {
        this.registry = registry;
    }

    public <T> Mono<T> timed(String operation, String collection, Mono<T> mono) {
        Timer.Sample sample = Timer.start(registry);
        return mono.doOnTerminate(() ->
                sample.stop(Timer.builder("couchbase.operation")
                        .tag("operation", operation)
                        .tag("collection", collection)
                        .register(registry)));
    }

    public <T> T timedSync(String operation, String collection, Supplier<T> supplier) {
        Timer.Sample sample = Timer.start(registry);
        try {
            return supplier.get();
        } finally {
            sample.stop(Timer.builder("couchbase.operation")
                    .tag("operation", operation)
                    .tag("collection", collection)
                    .register(registry));
        }
    }

    public void recordDuration(String operation, String collection, long durationMs) {
        Timer.builder("couchbase.operation")
                .tag("operation", operation)
                .tag("collection", collection)
                .register(registry)
                .record(durationMs, TimeUnit.MILLISECONDS);
    }

    public void incrementCounter(String name, String collection) {
        registry.counter(name, "collection", collection).increment();
    }
}
