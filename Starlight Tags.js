// ==UserScript==
// @name         Starlight Tags
// @description  Groups tags into Watched, Filter Zero, Spoilered, Hidden, and category-based sections on Philomena-based boorus.
// @author       PixelSpark987 - https://is.gd/PS987
// @icon         https://www.is.gd/TantabusAISVG
// @namespace    https://is.gd/PS987GH
// @version      2026-12-15_01
// @homepage     https://github.com/PixelSpark987/Starlight-Tags
// @downloadURL  https://raw.githubusercontent.com/PixelSpark987/Starlight-Tags/refs/heads/main/Starlight%20Tags.js
// @updateURL    https://raw.githubusercontent.com/PixelSpark987/Starlight-Tags/refs/heads/main/Starlight%20Tags.js
// Main Sites
// @match        *://derpibooru.org/*
// @match        *://*.derpibooru.org/*
// @match        *://lyrabooru.org/*
// @match        *://*.lyrabooru.org/*
// @match        *://manebooru.art/*
// @match        *://*.manebooru.art/*
// @match        *://ponerpics.org/*
// @match        *://*.ponerpics.org/*
// @match        *://tantabus.ai/*
// @match        *://*.tantabus.ai/*
// @match        *://twibooru.org/*
// @match        *://*.twibooru.org/*
// Other Sites
// @match        *://beastforge.org/*
// @match        *://*.beastforge.org/*
// @match        *://cutepa.ws/*
// @match        *://*.cutepa.ws/*
// @match        *://furbooru.org/*
// @match        *://*.furbooru.org/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // Minimal CSS for section spacing, sub-header layout, and pinned action bar
    const style = document.createElement('style');
    style.textContent = `
        .tm-tag-section {
            margin-bottom: 10px !important;
        }
        .tm-tag-section .block__header--sub {
            padding: 4px 10px !important;
        }
        .tm-tag-group.block__content {
            padding: 8px 10px !important;
        }
        .tm-pinned-tag-bar {
            margin-bottom: 4px !important;
        }
    `;
    document.head.appendChild(style);

    // Fallback category sort hierarchy for multi-category sections (like Watched or Other Tags)
    const categoryOrder = {
        'error': 1,
        'rating': 2,
        'origin': 3,
        'character': 4,
        'species': 5,
        'oc': 6,
        'body-type': 7,
        'content-official': 8,
        'content-fanmade': 9,
        '': 10 // Default / General tags
    };

    // Ordered section definitions matching your exact sequence
    const SECTION_DEFS = [
        { id: 'tm-watched-tags', title: '- Watched Tags' },
        { id: 'tm-filter-zero-tags', title: '- Filter Zero Tags' },
        { id: 'tm-spoilered-tags', title: '- Spoilered Tags' },
        { id: 'tm-hidden-tags', title: '- Hidden Tags' },
        { id: 'tm-error-tags', title: '- Error', category: 'error' },
        { id: 'tm-rating-tags', title: '- Rating', category: 'rating' },
        { id: 'tm-origin-tags', title: '- Origin', category: 'origin' },
        { id: 'tm-character-tags', title: '- Character', category: 'character' },
        { id: 'tm-species-tags', title: '- Species', category: 'species' },
        { id: 'tm-oc-tags', title: '- OC', category: 'oc' },
        { id: 'tm-body-type-tags', title: '- Body Type', category: 'body-type' },
        { id: 'tm-content-official-tags', title: '- Content Official', category: 'content-official' },
        { id: 'tm-content-fanmade-tags', title: '- Content Fanmade', category: 'content-fanmade' },
        { id: 'tm-other-tags', title: '- Other Tags' }
    ];

    // Map Philomena data-tag-category values to section IDs
    const CATEGORY_TO_SECTION_ID = {
        'error': 'tm-error-tags',
        'rating': 'tm-rating-tags',
        'origin': 'tm-origin-tags',
        'character': 'tm-character-tags',
        'species': 'tm-species-tags',
        'oc': 'tm-oc-tags',
        'body-type': 'tm-body-type-tags',
        'content-official': 'tm-content-official-tags',
        'content-fanmade': 'tm-content-fanmade-tags'
    };

    function createSection(id, title) {
        const section = document.createElement('div');
        section.id = id;
        section.className = 'block tm-tag-section';
        section.innerHTML = `
            <div class="block__header block__header--sub" style="font-weight: bold; font-size: 0.9em;">
                ${title}
            </div>
            <div class="tm-tag-group block__content tagsauce tag-list"></div>
        `;
        return section;
    }

    function sortTagGroup(container) {
        const tags = Array.from(container.children);
        if (tags.length <= 1) return;

        tags.sort((a, b) => {
            const catA = a.getAttribute('data-tag-category') || '';
            const catB = b.getAttribute('data-tag-category') || '';

            const orderA = categoryOrder[catA] ?? 10;
            const orderB = categoryOrder[catB] ?? 10;

            if (orderA !== orderB) {
                return orderA - orderB;
            }

            const nameA = a.getAttribute('data-tag-name') || '';
            const nameB = b.getAttribute('data-tag-name') || '';
            return nameA.localeCompare(nameB);
        });

        // Re-append in sorted order (DOM updates only if order changed)
        tags.forEach((tag, index) => {
            if (container.children[index] !== tag) {
                container.appendChild(tag);
            }
        });
    }

    function findTagControlsBar(tagsauce) {
        // Locate the native Tags / History button container via #edit-tags or existing pinned class
        const editBtn = document.getElementById('edit-tags') || document.querySelector('.js-tag-sauce-toggle');
        if (editBtn) {
            const parentBlock = editBtn.closest('.block, .block__header');
            if (parentBlock) {
                parentBlock.classList.add('tm-pinned-tag-bar');
                return parentBlock;
            }
        }

        const fallbackHeader = tagsauce.querySelector('.block__header.flex, .block__header:not(.block__header--sub)');
        if (fallbackHeader) {
            fallbackHeader.classList.add('tm-pinned-tag-bar');
            return fallbackHeader;
        }

        return null;
    }

    function organizeTags() {
        const tagsauce = document.querySelector('.tagsauce') || document.querySelector('[id^="image_tags_and_source_"]')?.nextElementSibling;
        if (!tagsauce) return;

        const tags = Array.from(tagsauce.querySelectorAll('.tag.dropdown'));
        if (tags.length === 0) return;

        // 1. Remove native empty tag-list container if present inside tagsauce
        const emptyNativeContent = tagsauce.querySelectorAll(':scope > .block__content');
        emptyNativeContent.forEach(container => {
            if (!container.classList.contains('tm-tag-group')) {
                container.remove();
            }
        });

        // 2. Ensure all custom tag sections exist inside tagsauce in the exact defined order
        const sectionMap = {};
        const groupMap = {};

        // Prepend in reverse order so the first entry in SECTION_DEFS sits at the top
        for (let i = SECTION_DEFS.length - 1; i >= 0; i--) {
            const def = SECTION_DEFS[i];
            let section = document.getElementById(def.id);
            if (!section) {
                section = createSection(def.id, def.title);
                tagsauce.prepend(section);
            }
            sectionMap[def.id] = section;
            groupMap[def.id] = section.querySelector('.tm-tag-group');
        }

        // 3. Route each tag into its priority section
        tags.forEach(tag => {
            const isWatched = tag.querySelector('.tag__state[title="Watched"]:not(.hidden)');
            const isFilterZero = tag.querySelector('.filter-zero-greyscale') !== null;
            const isSpoiled = tag.querySelector('.tag__state[title="Spoilered"]:not(.hidden), .tag__state[title="Spoiled"]:not(.hidden)');
            const isHidden = tag.querySelector('.tag__state[title="Hidden"]:not(.hidden)');
            const category = (tag.getAttribute('data-tag-category') || '').trim().toLowerCase();

            let targetSectionId = 'tm-other-tags';

            if (isWatched) {
                targetSectionId = 'tm-watched-tags';
            } else if (isFilterZero) {
                targetSectionId = 'tm-filter-zero-tags';
            } else if (isSpoiled) {
                targetSectionId = 'tm-spoilered-tags';
            } else if (isHidden) {
                targetSectionId = 'tm-hidden-tags';
            } else if (CATEGORY_TO_SECTION_ID[category]) {
                targetSectionId = CATEGORY_TO_SECTION_ID[category];
            }

            const targetGroup = groupMap[targetSectionId];

            // Only move the DOM node if it isn't already inside the target group
            if (targetGroup && tag.parentElement !== targetGroup) {
                targetGroup.appendChild(tag);
            }
        });

        // 4. Sort every tag group internally, update header counts + visibility, and locate top-most active section
        let topMostVisibleSection = null;

        SECTION_DEFS.forEach(def => {
            const section = sectionMap[def.id];
            const group = groupMap[def.id];
            if (!section || !group) return;

            sortTagGroup(group);

            const count = group.children.length;
            const header = section.querySelector('.block__header');
            if (header) {
                header.textContent = `${def.title} - ${count}`;
            }

            if (count > 0) {
                section.style.display = '';
                if (!topMostVisibleSection) {
                    topMostVisibleSection = section;
                }
            } else {
                section.style.display = 'none';
            }
        });

        // 5. Pin the Tags / History bar directly above the current top-most visible section
        const tagControlsBar = findTagControlsBar(tagsauce);
        if (tagControlsBar && topMostVisibleSection) {
            if (topMostVisibleSection.previousElementSibling !== tagControlsBar) {
                topMostVisibleSection.before(tagControlsBar);
            }
        }
    }

    // Run on initial page load
    organizeTags();

    // Listen for clicks on Watch/Unwatch/Spoiler/Hide dropdown buttons directly
    document.addEventListener('click', (event) => {
        const link = event.target.closest('a[data-tag-action]');
        if (link) {
            let attempts = 0;
            const interval = setInterval(() => {
                organizeTags();
                attempts++;
                if (attempts >= 20) {
                    clearInterval(interval);
                }
            }, 100);
        }
    });

    // Observer setup: Watch for DOM structure AND class attribute changes
    let isProcessing = false;
    const observer = new MutationObserver(() => {
        if (isProcessing) return;
        isProcessing = true;

        organizeTags();

        setTimeout(() => { isProcessing = false; }, 50);
    });

    const targetNode = document.querySelector('.js-tagsauce') || document.body;
    observer.observe(targetNode, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['class']
    });
})();
