package com.codelry.util.viewer.model;

import com.codelry.util.viewer.config.CollectionLocation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

public record ConnectRequest(
        @NotBlank String connectionString,
        @NotBlank String username,
        @NotBlank String password,
        boolean sslEnabled,
        String trustCertificate,
        @NotNull @Valid CollectionLocation dataCollection,
        @NotNull @Valid CollectionLocation cacheCollection
) {
}
