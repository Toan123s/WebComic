package com.comichub.repository;

import com.comichub.entity.ComicCategory;
import com.comichub.entity.ComicCategoryId;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface ComicCategoryRepository
        extends JpaRepository<ComicCategory, ComicCategoryId> {

    @EntityGraph(attributePaths = "category")
    List<ComicCategory> findAllById_ComicId(Long comicId);

    @Query("""
            SELECT comicCategory
            FROM ComicCategory comicCategory
            JOIN FETCH comicCategory.category
            WHERE comicCategory.id.comicId IN :comicIds
            """)
    List<ComicCategory> findAllWithCategoriesByComicIds(
            @Param("comicIds") List<Long> comicIds);

    boolean existsById_CategoryId(Integer categoryId);

    void deleteAllById_ComicId(Long comicId);
}

