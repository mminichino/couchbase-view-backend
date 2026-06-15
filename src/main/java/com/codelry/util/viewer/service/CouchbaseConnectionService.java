package com.codelry.util.viewer.service;

import com.codelry.util.viewer.config.CollectionLocation;
import com.codelry.util.viewer.config.ViewerProperties;
import com.codelry.util.viewer.model.ConnectRequest;
import com.codelry.util.viewer.model.ConnectionStatusResponse;
import com.couchbase.client.java.Cluster;
import com.couchbase.client.java.ReactiveBucket;
import com.couchbase.client.java.ReactiveCluster;
import com.couchbase.client.java.ReactiveCollection;
import com.couchbase.client.java.env.ClusterEnvironment;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import reactor.core.publisher.Mono;
import reactor.core.scheduler.Schedulers;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.time.Duration;
import java.time.Instant;
import java.util.concurrent.locks.ReentrantLock;

@Service
public class CouchbaseConnectionService {

    private static final Logger log = LoggerFactory.getLogger(CouchbaseConnectionService.class);

    private final ReentrantLock lock = new ReentrantLock();
    private final ViewerProperties properties;

    private Cluster cluster;
    private ReactiveCluster reactiveCluster;
    private ConnectRequest activeRequest;
    private ConnectionStatusResponse status = ConnectionStatusResponse.disconnected();
    private Instant connectedAt;

    public CouchbaseConnectionService(ViewerProperties properties) {
        this.properties = properties;
    }

    public Mono<ConnectionStatusResponse> connect(ConnectRequest request) {
        return Mono.fromCallable(() -> connectBlocking(request))
                .subscribeOn(Schedulers.boundedElastic());
    }

    public ConnectionStatusResponse getStatus() {
        lock.lock();
        try {
            return status;
        } finally {
            lock.unlock();
        }
    }

    public Cluster requireCluster() {
        lock.lock();
        try {
            if (status.state() != ConnectionStatusResponse.ConnectionState.CONNECTED || cluster == null) {
                throw new CouchbaseNotConnectedException();
            }
            return cluster;
        } finally {
            lock.unlock();
        }
    }

    public ReactiveCluster requireReactiveCluster() {
        lock.lock();
        try {
            if (status.state() != ConnectionStatusResponse.ConnectionState.CONNECTED || reactiveCluster == null) {
                throw new CouchbaseNotConnectedException();
            }
            return reactiveCluster;
        } finally {
            lock.unlock();
        }
    }

    public ReactiveCollection requireDataCollection() {
        return requireCollection(activeRequest.dataCollection());
    }

    public ReactiveCollection requireCacheCollection() {
        return requireCollection(activeRequest.cacheCollection());
    }

    public CollectionLocation dataLocation() {
        lock.lock();
        try {
            ensureConnected();
            return activeRequest.dataCollection();
        } finally {
            lock.unlock();
        }
    }

    public CollectionLocation cacheLocation() {
        lock.lock();
        try {
            ensureConnected();
            return activeRequest.cacheCollection();
        } finally {
            lock.unlock();
        }
    }

    private ConnectionStatusResponse connectBlocking(ConnectRequest request) {
        lock.lock();
        try {
            status = ConnectionStatusResponse.connecting(request);
            disconnectInternal();

            try {
                ClusterEnvironment environment = buildEnvironment(request);
                cluster = Cluster.connect(
                        request.connectionString(),
                        com.couchbase.client.java.ClusterOptions.clusterOptions(
                                        request.username(),
                                        request.password()
                                )
                                .environment(environment)
                );
                cluster.waitUntilReady(Duration.ofSeconds(30));
                reactiveCluster = cluster.reactive();

                cluster.bucket(request.dataCollection().bucket()).waitUntilReady(Duration.ofSeconds(30));
                if (!request.cacheCollection().bucket().equals(request.dataCollection().bucket())) {
                    cluster.bucket(request.cacheCollection().bucket()).waitUntilReady(Duration.ofSeconds(30));
                }

                activeRequest = request;
                connectedAt = Instant.now();
                status = ConnectionStatusResponse.connected(request, connectedAt);
                log.info("Connected to Couchbase at {}", request.connectionString());
                return status;
            } catch (Exception e) {
                disconnectInternal();
                status = ConnectionStatusResponse.failed(request, e.getMessage());
                log.error("Failed to connect to Couchbase: {}", e.getMessage());
                throw new IllegalStateException("Failed to connect to Couchbase: " + e.getMessage(), e);
            }
        } finally {
            lock.unlock();
        }
    }

    private ClusterEnvironment buildEnvironment(ConnectRequest request) {
        ClusterEnvironment.Builder builder = ClusterEnvironment.builder();
        int kvConnections = properties.cacheBuild().kvConnections();
        builder.ioConfig(io -> io.numKvConnections(kvConnections));
        if (request.sslEnabled()) {
            builder.securityConfig(security -> {
                security.enableTls(true);
                if (request.trustCertificate() != null && !request.trustCertificate().isBlank()) {
                    security.trustCertificates(parseCertificates(request.trustCertificate()));
                }
            });
        }
        return builder.build();
    }

    private static java.util.List<X509Certificate> parseCertificates(String pemContent) {
        try {
            CertificateFactory factory = CertificateFactory.getInstance("X.509");
            @SuppressWarnings("unchecked")
            java.util.List<X509Certificate> certificates = (java.util.List<X509Certificate>) factory.generateCertificates(
                    new ByteArrayInputStream(pemContent.getBytes(StandardCharsets.UTF_8))
            );
            return certificates;
        } catch (Exception e) {
            throw new IllegalArgumentException("Invalid trust certificate PEM content", e);
        }
    }

    private ReactiveCollection requireCollection(CollectionLocation location) {
        lock.lock();
        try {
            ensureConnected();
            ReactiveBucket bucket = reactiveCluster.bucket(location.bucket());
            return bucket.scope(location.scope()).collection(location.collection());
        } finally {
            lock.unlock();
        }
    }

    private void ensureConnected() {
        if (status.state() != ConnectionStatusResponse.ConnectionState.CONNECTED || activeRequest == null) {
            throw new CouchbaseNotConnectedException();
        }
    }

    private void disconnectInternal() {
        if (cluster != null) {
            try {
                cluster.disconnect();
            } catch (Exception e) {
                log.debug("Error disconnecting cluster: {}", e.getMessage());
            }
        }
        cluster = null;
        reactiveCluster = null;
        activeRequest = null;
        connectedAt = null;
    }
}
