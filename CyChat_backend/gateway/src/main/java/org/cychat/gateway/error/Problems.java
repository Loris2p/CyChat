package org.cychat.gateway.error;

import java.nio.charset.StandardCharsets;

import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.web.server.ServerWebExchange;

final class Problems {

    private Problems() {
    }

    static byte[] body(HttpStatusCode status, ServerWebExchange exchange) {
        HttpStatus known = HttpStatus.resolve(status.value());
        String title = known != null ? known.getReasonPhrase() : "Error";
        String json = "{\"type\":\"about:blank\""
                + ",\"title\":\"" + escape(title) + "\""
                + ",\"status\":" + status.value()
                + ",\"detail\":\"" + escape(detail(status.value())) + "\""
                + ",\"instance\":\"" + escape(exchange.getRequest().getPath().value()) + "\""
                + ",\"requestId\":\"" + escape(exchange.getRequest().getId()) + "\"}";
        return json.getBytes(StandardCharsets.UTF_8);
    }

    private static String detail(int status) {
        return switch (status) {
            case 400 -> "Requête invalide.";
            case 401 -> "Jeton d'authentification manquant, invalide ou expiré.";
            case 403 -> "Accès refusé.";
            case 404 -> "Ressource introuvable.";
            case 405 -> "Méthode non autorisée.";
            case 429 -> "Trop de requêtes, réessayez dans un instant.";
            case 502 -> "Réponse invalide du service en aval.";
            case 503 -> "Service momentanément indisponible.";
            case 504 -> "Le service en aval n'a pas répondu à temps.";
            default -> status >= 500 ? "Erreur interne de la passerelle." : "Requête refusée.";
        };
    }

    private static String escape(String value) {
        StringBuilder sb = new StringBuilder(value.length());
        for (char c : value.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                case '\n' -> sb.append("\\n");
                case '\r' -> sb.append("\\r");
                case '\t' -> sb.append("\\t");
                default -> {
                    if (c < 0x20) {
                        sb.append(String.format("\\u%04x", (int) c));
                    } else {
                        sb.append(c);
                    }
                }
            }
        }
        return sb.toString();
    }
}