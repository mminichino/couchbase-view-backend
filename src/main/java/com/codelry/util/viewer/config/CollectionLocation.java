package com.codelry.util.viewer.config;

import jakarta.validation.constraints.NotBlank;

public record CollectionLocation(
        @NotBlank String bucket,
        @NotBlank String scope,
        @NotBlank String collection
) {

    public String keyspace() {
        return "`" + bucket + "`.`" + scope + "`.`" + collection + "`";
    }
}
