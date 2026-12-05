package com.comichub.repository;

import com.comichub.entity.ReaderAiChatMessage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ReaderAiChatMessageRepository
        extends JpaRepository<ReaderAiChatMessage, Long> {

    List<ReaderAiChatMessage> findAllByConversation_IdOrderByIdAsc(Long conversationId);

    List<ReaderAiChatMessage> findTop9ByConversation_IdOrderByIdDesc(Long conversationId);

    boolean existsByConversation_Id(Long conversationId);

    void deleteAllByConversation_Id(Long conversationId);
}
