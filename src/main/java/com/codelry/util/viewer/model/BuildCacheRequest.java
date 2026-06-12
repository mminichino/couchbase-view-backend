package com.codelry.util.viewer.model;

import jakarta.validation.constraints.NotEmpty;

import java.util.Map;

public record BuildCacheRequest(
        @NotEmpty Map<String, String> filters
) {
}
