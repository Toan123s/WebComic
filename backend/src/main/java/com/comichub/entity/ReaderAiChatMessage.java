package com.comichub.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.Table;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

import java.time.LocalDateTime;

@Entity
@Table(name = "reader_ai_chat_messages")
@Getter
@Setter
@NoArgsConstructor
public class ReaderAiChatMessage {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "conversation_id", nullable = false)
    private ReaderAiConversation conversation;

    @Column(nullable = false, length = 10, columnDefinition = "VARCHAR(10)")
    private String role;

    @Column(nullable = false, columnDefinition = "NVARCHAR(MAX)")
    private String content;

    @Column(name = "recommended_comic_ids", columnDefinition = "NVARCHAR(500)")
    private String recommendedComicIds;

    @Column(name = "created_at", nullable = false)
    private LocalDateTime createdAt;
}
