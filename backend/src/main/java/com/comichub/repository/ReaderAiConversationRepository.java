package com.comichub.repository;

import com.comichub.entity.ReaderAiConversation;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReaderAiConversationRepository
        extends JpaRepository<ReaderAiConversation, Long> {

    List<ReaderAiConversation> findAllByUser_IdOrderByUpdatedAtDesc(Long userId);

    Optional<ReaderAiConversation> findByIdAndUser_Id(Long id, Long userId);
}
