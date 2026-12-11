package org.cychat.gateway.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties(prefix = "cychat.firebase")
public record FirebaseProperties(String projectId, String issuer, String jwkSetUri) {

    private static final String DEFAULT_JWK_SET_URI =
            "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";

    public FirebaseProperties {
        if (projectId == null || projectId.isBlank()) {
            throw new IllegalStateException(
                    "cychat.firebase.project-id est obligatoire (variable d'environnement FIREBASE_PROJECT_ID)");
        }
        if (issuer == null || issuer.isBlank()) {
            issuer = "https://securetoken.google.com/" + projectId;
        }
        if (jwkSetUri == null || jwkSetUri.isBlank()) {
            jwkSetUri = DEFAULT_JWK_SET_URI;
        }
    }
}