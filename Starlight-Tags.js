// ==UserScript==
// @name         Starlight Tags
// @description  Groups tags into Watched, Filter Zero, Spoilered, Hidden, and category-based sections on Philomena-based boorus.
// @author       PixelSpark987 - https://is.gd/PS987
// @icon         https://www.is.gd/TantabusAISVG
// @namespace    https://is.gd/PS987GH
// @version      2026-12-23_01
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
// @match        *://mobius.social/*
// @match        *://*.mobius.social/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // =========================================================================
    // MASTER SECTION LIST
    // Swap lines in any order to rearrange sections on-site and set priority.
    // Supported formats:
    //   'state:watched; - Watched Tags'
    //   'state:filter-zero; - Filter Zero Tags'
    //   'state:spoilered; - Spoilered Tags'
    //   'state:hidden; - Hidden Tags'
    //   'data-tag-category="rating"; - Rating'
    // Any uncategorised/unmatched tags fall into '- Other Tags' at the end.
    // =========================================================================
    const SECTION_LIST = [
        'data-tag-category="error"; - Error',
        'state:watched; - Watched Tags',
        'state:filter-zero; - Filter Zero Tags',
        'state:spoilered; - Spoilered Tags',
        'state:hidden; - Hidden Tags',
        'data-tag-category="rating"; - Rating',
        'data-tag-category="origin"; - Origin',
        'data-tag-category="character"; - Character',
        'data-tag-category="species"; - Species',
        'data-tag-category="body-type"; - Body Type',
        'data-tag-category="oc"; - OC',
        'data-tag-category="content-official"; - Content Official',
        'data-tag-category="spoiler"; - Content Official - Spoilers', // Happy birthday, Neuro!!!
        'data-tag-category="content-fanmade"; - Content Fanmade',
        'data-tag-category="toy"; - Toy',
        'data-tag-category="fetish"; - Fetish',
    ];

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

    function slugify(value) {
        const cleaned = value
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, '-')
            .replace(/^-+|-+$/g, '');
        return cleaned || 'section';
    }

    function isFilterZeroTag(tag) {
        if (!tag) return false;
        if (tag.classList?.contains('filter-zero-greyscale')) return true;
        if (tag.querySelector('.filter-zero-greyscale, [class*="filter-zero"]')) return true;
        const classBlob = `${tag.className || ''} ${Array.from(tag.children).map(el => el.className || '').join(' ')}`;
        return /filter[-_]?zero/i.test(classBlob);
    }

    function matchesRule(tag, rule) {
        if (rule.type === 'state') {
            if (rule.state === 'watched') {
                return tag.querySelector('.tag__state[title="Watched"]:not(.hidden)') !== null;
            }
            if (rule.state === 'filter-zero') {
                return isFilterZeroTag(tag);
            }
            if (rule.state === 'spoilered') {
                return tag.querySelector('.tag__state[title="Spoilered"]:not(.hidden), .tag__state[title="Spoiled"]:not(.hidden)') !== null;
            }
            if (rule.state === 'hidden') {
                return tag.querySelector('.tag__state[title="Hidden"]:not(.hidden)') !== null;
            }
            return false;
        }

        if (rule.type === 'category') {
            const category = (tag.getAttribute('data-tag-category') || '').trim().toLowerCase();
            return category === rule.category;
        }

        return false;
    }

    function parseSectionList(rawList) {
        const rules = [];
        const categoryOrder = {};

        rawList.forEach((entry, index) => {
            if (typeof entry !== 'string') return;

            const catMatch = entry.match(/data-tag-category\s*=\s*["']([^"']*)["']\s*;\s*(.+)$/i);
            if (catMatch) {
                const category = catMatch[1].trim().toLowerCase();
                const title = catMatch[2].trim();
                const id = `tm-cat-${slugify(category)}-${index}`;

                rules.push({
                    id,
                    title,
                    type: 'category',
                    category,
                    priority: index + 1
                });

                if (categoryOrder[category] === undefined) {
                    categoryOrder[category] = index + 1;
                }
                return;
            }

            const stateMatch = entry.match(/^state\s*:\s*([a-z0-9_-]+)\s*;\s*(.+)$/i);
            if (stateMatch) {
                const state = stateMatch[1].trim().toLowerCase();
                const title = stateMatch[2].trim();
                const id = `tm-state-${slugify(state)}-${index}`;

                rules.push({
                    id,
                    title,
                    type: 'state',
                    state,
                    priority: index + 1
                });
            }
        });

        const fallbackPriority = rawList.length + 1;
        categoryOrder[''] = fallbackPriority;

        const otherDef = {
            id: 'tm-other-tags',
            title: '- Other Tags',
            type: 'fallback',
            priority: fallbackPriority
        };

        const sectionDefs = [...rules, otherDef];

        return {
            rules,
            otherDef,
            sectionDefs,
            categoryOrder,
            fallbackPriority
        };
    }

    const {
        rules: SECTION_RULES,
        otherDef: OTHER_SECTION_DEF,
        sectionDefs: SECTION_DEFS,
        categoryOrder,
        fallbackPriority
    } = parseSectionList(SECTION_LIST);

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
            const catA = (a.getAttribute('data-tag-category') || '').trim().toLowerCase();
            const catB = (b.getAttribute('data-tag-category') || '').trim().toLowerCase();

            const orderA = categoryOrder[catA] ?? fallbackPriority;
            const orderB = categoryOrder[catB] ?? fallbackPriority;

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
        // Locate the native Tags / History button container via #edit-tags, tag history links, or existing pinned class
        const editBtn =
            document.getElementById('edit-tags') ||
            document.querySelector('.js-tag-sauce-toggle') ||
            tagsauce.parentElement?.querySelector('a[href*="/tag_changes"], a[title="Tag history"]') ||
            document.querySelector('a[href*="/tag_changes"], a[title="Tag history"]');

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

    function getTargetSectionId(tag) {
        for (let i = 0; i < SECTION_RULES.length; i++) {
            const rule = SECTION_RULES[i];
            if (matchesRule(tag, rule)) {
                return rule.id;
            }
        }
        return OTHER_SECTION_DEF.id;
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

        // 3. Route each tag into its matching section based on SECTION_LIST order
        tags.forEach(tag => {
            const targetSectionId = getTargetSectionId(tag);
            const targetGroup = groupMap[targetSectionId];

            // Only move the DOM node if it isn't already inside the target group
            if (targetGroup && tag.parentElement !== targetGroup) {
                targetGroup.appendChild(tag);
            }
        });

        // 4. Stray-tag verification pass to catch any tag still sitting outside its expected group
        tags.forEach(tag => {
            const expectedGroup = groupMap[getTargetSectionId(tag)];
            if (expectedGroup && tag.parentElement !== expectedGroup) {
                expectedGroup.appendChild(tag);
            }
        });

        // 5. Sort every tag group internally, update header counts + visibility, and locate top-most active section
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

        // 6. Pin the Tags / History bar directly above the current top-most visible section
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

    // Periodic safety check every 2 seconds to catch late-applied Filter Zero styling or stray tags
    setInterval(() => {
        organizeTags();
    }, 2000);
})();
