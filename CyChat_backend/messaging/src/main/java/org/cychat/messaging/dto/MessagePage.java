package org.cychat.messaging.dto;

import java.util.List;

public record MessagePage(List<MessageResponse> items, String nextCursor) {
}
