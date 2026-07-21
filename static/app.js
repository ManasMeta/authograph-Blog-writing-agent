// Blog Writer Agent — Application Logic (Vanilla JS)
document.addEventListener("DOMContentLoaded", () => {
    // --- Application State ---
    let currentThreadId = null;
    let pollInterval = null;
    let currentPlanTasks = [];

    // --- DOM Element References ---
    const topicInput = document.getElementById("topic-input");
    const asOfInput = document.getElementById("as-of-input");
    const generateImagesInput = document.getElementById("generate-images-input");
    const btnGenerate = document.getElementById("btn-generate");
    const btnGenerateText = document.getElementById("btn-generate-text");
    const btnGenerateSpinner = document.getElementById("btn-generate-spinner");
    const pastBlogsList = document.getElementById("past-blogs-list");

    const statusPill = document.getElementById("status-pill");
    const metricMode = document.getElementById("metric-mode");
    const metricEvidence = document.getElementById("metric-evidence");
    const metricSections = document.getElementById("metric-sections");
    const metricWords = document.getElementById("metric-words");

    const hitlBanner = document.getElementById("hitl-banner");
    const btnApprove = document.getElementById("btn-approve");
    const btnRegenerate = document.getElementById("btn-regenerate");

    const tabBtns = document.querySelectorAll(".tab-btn");
    const tabPanes = document.querySelectorAll(".tab-pane");

    const planEmptyState = document.getElementById("plan-empty-state");
    const planContent = document.getElementById("plan-content");
    const editTitle = document.getElementById("edit-title");
    const editAudience = document.getElementById("edit-audience");
    const editTone = document.getElementById("edit-tone");
    const editKind = document.getElementById("edit-kind");
    const tasksTableBody = document.getElementById("tasks-table-body");
    const btnAddSection = document.getElementById("btn-add-section");

    const evidenceEmptyState = document.getElementById("evidence-empty-state");
    const evidenceList = document.getElementById("evidence-list");
    const evidenceBadgeCount = document.getElementById("evidence-badge-count");

    const previewEmptyState = document.getElementById("preview-empty-state");
    const previewContent = document.getElementById("preview-content");
    const articleStats = document.getElementById("article-stats");
    const markdownOutput = document.getElementById("markdown-output");
    const btnCopyMd = document.getElementById("btn-copy-md");
    const btnDownloadMd = document.getElementById("btn-download-md");
    const btnDownloadZip = document.getElementById("btn-download-zip");

    const imagesEmptyState = document.getElementById("images-empty-state");
    const imagesContent = document.getElementById("images-content");
    const imagesGrid = document.getElementById("images-grid");
    const btnDownloadImages = document.getElementById("btn-download-images");

    const logsTerminal = document.getElementById("logs-terminal");

    // --- Set Default Date ---
    if (asOfInput) {
        asOfInput.value = new Date().toISOString().split("T")[0];
    }

    // --- Tab Switching Logic ---
    tabBtns.forEach(btn => {
        btn.addEventListener("click", () => {
            tabBtns.forEach(b => b.classList.remove("active"));
            tabPanes.forEach(p => p.classList.remove("active"));
            btn.classList.add("active");
            const targetId = btn.getAttribute("data-tab");
            document.getElementById(targetId).classList.add("active");
        });
    });

    // --- Helper Functions ---
    function countWords(text) {
        if (!text) return 0;
        const matches = text.match(/\w+/g);
        return matches ? matches.length : 0;
    }

    function estReadingTime(words) {
        return Math.max(1, Math.round(words / 200));
    }

    function setGeneratingState(isGenerating) {
        if (isGenerating) {
            btnGenerate.disabled = true;
            btnGenerateText.textContent = "Planning...";
            btnGenerateSpinner.classList.remove("hidden");
        } else {
            btnGenerate.disabled = false;
            btnGenerateText.textContent = "✨ Generate Blog";
            btnGenerateSpinner.classList.add("hidden");
        }
    }

    // --- API Calls ---
    async function fetchPastBlogs() {
        try {
            const res = await fetch("/api/past-blogs");
            const files = await res.json();
            if (!files || files.length === 0) {
                pastBlogsList.innerHTML = '<div class="past-blog-item">No saved blogs found (*.md).</div>';
                return;
            }

            pastBlogsList.innerHTML = "";
            files.forEach(f => {
                const item = document.createElement("div");
                item.className = "past-blog-item";
                item.textContent = `📄 ${f.title}`;
                item.title = f.filename;
                item.addEventListener("click", () => loadPastBlog(f.filename));
                pastBlogsList.appendChild(item);
            });
        } catch (err) {
            pastBlogsList.innerHTML = '<div class="past-blog-item">Failed to load past blogs.</div>';
        }
    }

    async function loadPastBlog(filename) {
        try {
            const res = await fetch(`/api/past-blogs/${encodeURIComponent(filename)}`);
            const data = await res.json();

            // Set Markdown preview directly
            previewEmptyState.classList.add("hidden");
            previewContent.classList.remove("hidden");
            markdownOutput.innerHTML = marked.parse(data.content || "");
            
            const words = countWords(data.content);
            articleStats.innerHTML = `📊 <strong>${words.toLocaleString()} words</strong> | ⏱️ <strong>~${estReadingTime(words)} min read</strong>`;

            // Prefill topic textarea
            topicInput.value = data.title;

            // Switch to Markdown Preview tab
            document.querySelector('[data-tab="tab-preview"]').click();
        } catch (err) {
            alert(`Failed to load blog: ${filename}`);
        }
    }

    async function startGeneration() {
        const topic = topicInput.value.trim();
        if (!topic) {
            alert("Please enter a blog topic or prompt.");
            return;
        }

        setGeneratingState(true);
        if (pollInterval) clearInterval(pollInterval);
        editTitle.dataset.initialized = ""; // Reset plan initialization

        try {
            const res = await fetch("/api/generate", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ 
                    topic: topic, 
                    as_of: asOfInput.value,
                    generate_images: generateImagesInput ? generateImagesInput.checked : false
                })
            });
            const data = await res.json();
            currentThreadId = data.thread_id;

            // Start polling for progress
            pollInterval = setInterval(pollState, 1500);
            pollState();
        } catch (err) {
            setGeneratingState(false);
            alert("Error starting generation pipeline.");
        }
    }

    async function pollState() {
        if (!currentThreadId) return;

        try {
            const res = await fetch(`/api/state/${currentThreadId}`);
            const data = await res.json();
            updateUI(data);

            if (data.run_state === "complete" || data.run_state === "error") {
                clearInterval(pollInterval);
                setGeneratingState(false);
                fetchPastBlogs();
            } else if (data.run_state === "paused_for_approval") {
                setGeneratingState(false);
            }
        } catch (err) {
            console.error("Polling error:", err);
        }
    }

    function updateUI(data) {
        // 1. Status Pill
        statusPill.className = "status-pill";
        if (data.run_state === "running_planner" || data.run_state === "running_workers") {
            statusPill.textContent = data.run_state === "running_planner" ? "Planning..." : "Drafting...";
            statusPill.classList.add("status-running");
        } else if (data.is_paused) {
            statusPill.textContent = "Paused for Approval";
            statusPill.classList.add("status-paused");
        } else if (data.run_state === "complete") {
            statusPill.textContent = "Complete";
            statusPill.classList.add("status-complete");
        } else {
            statusPill.textContent = "Idle";
            statusPill.classList.add("status-idle");
        }

        // 2. Metrics Row
        metricMode.textContent = data.mode ? data.mode.replace("_", " ").toUpperCase() : "—";
        metricEvidence.textContent = `${(data.evidence || []).length} Sources`;
        metricSections.textContent = `${(data.plan?.tasks || []).length} Sections`;
        
        const wCount = countWords(data.final_md);
        metricWords.textContent = wCount > 0 ? `${wCount.toLocaleString()} words` : "Pending";

        // 3. HITL Callout Banner
        if (data.is_paused) {
            hitlBanner.classList.remove("hidden");
        } else {
            hitlBanner.classList.add("hidden");
        }

        // 4. Plan & Outline Tab
        if (data.plan) {
            planEmptyState.classList.add("hidden");
            planContent.classList.remove("hidden");

            // Avoid overwriting input fields while user is typing if already populated
            if (!editTitle.dataset.initialized) {
                editTitle.value = data.plan.blog_title || "";
                editAudience.value = data.plan.audience || "";
                editTone.value = data.plan.tone || "";
                editKind.value = data.plan.blog_kind || "explainer";
                
                renderTasksTable(data.plan.tasks || []);
                editTitle.dataset.initialized = "true";
            }
        }

        // 5. Evidence Tab
        evidenceBadgeCount.textContent = (data.evidence || []).length;
        if (data.evidence && data.evidence.length > 0) {
            evidenceEmptyState.classList.add("hidden");
            evidenceList.classList.remove("hidden");

            evidenceList.innerHTML = data.evidence.map(e => `
                <div class="evidence-card">
                    <div class="evidence-title">${e.title || 'Untitled Source'}</div>
                    <div class="evidence-meta">Source: <strong>${e.source || 'Web'}</strong> ${e.published_at ? '· ' + e.published_at : ''}</div>
                    <a href="${e.url}" target="_blank" class="evidence-link">${e.url}</a>
                </div>
            `).join("");
        }

        // 6. Markdown Preview Tab
        if (data.final_md) {
            previewEmptyState.classList.add("hidden");
            previewContent.classList.remove("hidden");
            markdownOutput.innerHTML = marked.parse(data.final_md);
            articleStats.innerHTML = `📊 <strong>${wCount.toLocaleString()} words</strong> | ⏱️ <strong>~${estReadingTime(wCount)} min read</strong>`;
        }

        // 7. Diagrams Tab
        if (data.image_specs && data.image_specs.length > 0) {
            imagesEmptyState.classList.add("hidden");
            imagesContent.classList.remove("hidden");
            imagesGrid.innerHTML = data.image_specs.map(img => `
                <div class="image-card">
                    <img src="/images/${img.filename}" alt="${img.alt}" onerror="this.src='https://via.placeholder.com/400x300?text=Diagram+Generating...'">
                    <div class="image-caption">${img.caption || img.filename}</div>
                </div>
            `).join("");
        }

        // 8. Terminal Logs Tab
        if (data.logs && data.logs.length > 0) {
            logsTerminal.textContent = data.logs.join("\n\n");
            logsTerminal.scrollTop = logsTerminal.scrollHeight;
        }
    }

    function renderTasksTable(tasks) {
        currentPlanTasks = tasks;
        tasksTableBody.innerHTML = "";

        tasks.forEach((t, idx) => {
            const tr = document.createElement("tr");
            tr.innerHTML = `
                <td><strong>${t.id || (idx + 1)}</strong></td>
                <td><input type="text" class="task-title-input" value="${t.title || ''}" data-idx="${idx}"></td>
                <td><input type="number" class="task-words-input" value="${t.target_words || 300}" step="25" min="50" max="2000" data-idx="${idx}"></td>
                <td><input type="checkbox" class="task-code-chk" ${t.requires_code ? 'checked' : ''} data-idx="${idx}"></td>
                <td><input type="checkbox" class="task-res-chk" ${t.requires_research ? 'checked' : ''} data-idx="${idx}"></td>
                <td><input type="checkbox" class="task-cit-chk" ${t.requires_citations ? 'checked' : ''} data-idx="${idx}"></td>
                <td><button class="btn btn-sm btn-outline btn-del-task" data-idx="${idx}">❌</button></td>
            `;
            tasksTableBody.appendChild(tr);
        });

        // Bind delete buttons
        document.querySelectorAll(".btn-del-task").forEach(btn => {
            btn.addEventListener("click", (e) => {
                const idx = parseInt(e.target.getAttribute("data-idx"));
                currentPlanTasks.splice(idx, 1);
                renderTasksTable(currentPlanTasks);
            });
        });
    }

    function collectEditedPlanData() {
        const rows = tasksTableBody.querySelectorAll("tr");
        const updatedTasks = [];

        rows.forEach((row, idx) => {
            const titleInput = row.querySelector(".task-title-input");
            const wordsInput = row.querySelector(".task-words-input");
            const codeChk = row.querySelector(".task-code-chk");
            const resChk = row.querySelector(".task-res-chk");
            const citChk = row.querySelector(".task-cit-chk");

            if (titleInput) {
                updatedTasks.push({
                    id: idx + 1,
                    title: titleInput.value.trim() || `Section ${idx + 1}`,
                    target_words: parseInt(wordsInput.value) || 300,
                    requires_code: codeChk ? codeChk.checked : false,
                    requires_research: resChk ? resChk.checked : false,
                    requires_citations: citChk ? citChk.checked : false,
                });
            }
        });

        return {
            blog_title: editTitle.value.trim() || "Untitled Blog",
            audience: editAudience.value.trim() || "Technical Readers",
            tone: editTone.value.trim() || "Informative & Professional",
            blog_kind: editKind.value,
            tasks: updatedTasks
        };
    }

    async function approvePlan() {
        if (!currentThreadId) return;

        btnApprove.disabled = true;
        btnApprove.textContent = "Resuming Execution...";

        const payload = collectEditedPlanData();

        try {
            await fetch(`/api/approve/${currentThreadId}`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload)
            });

            hitlBanner.classList.add("hidden");
            setGeneratingState(true);

            // Resume polling
            if (pollInterval) clearInterval(pollInterval);
            pollInterval = setInterval(pollState, 1500);
            pollState();
        } catch (err) {
            alert("Failed to approve plan.");
        } finally {
            btnApprove.disabled = false;
            btnApprove.textContent = "✅ Approve & Write Blog";
        }
    }

    async function regeneratePlan() {
        if (!currentThreadId) return;

        try {
            const res = await fetch(`/api/regenerate/${currentThreadId}`, { method: "POST" });
            const data = await res.json();
            currentThreadId = data.thread_id;

            hitlBanner.classList.add("hidden");
            setGeneratingState(true);
            editTitle.dataset.initialized = ""; // Reset plan initialization

            if (pollInterval) clearInterval(pollInterval);
            pollInterval = setInterval(pollState, 1500);
            pollState();
        } catch (err) {
            alert("Failed to regenerate plan.");
        }
    }

    // --- Bind Event Listeners ---
    btnGenerate.addEventListener("click", startGeneration);
    btnApprove.addEventListener("click", approvePlan);
    btnRegenerate.addEventListener("click", regeneratePlan);

    btnAddSection.addEventListener("click", () => {
        currentPlanTasks.push({
            id: currentPlanTasks.length + 1,
            title: "New Section Title",
            target_words: 300,
            requires_code: false,
            requires_research: false,
            requires_citations: false
        });
        renderTasksTable(currentPlanTasks);
    });

    btnCopyMd.addEventListener("click", () => {
        const text = markdownOutput.innerText;
        navigator.clipboard.writeText(text).then(() => alert("Markdown copied to clipboard!"));
    });

    btnDownloadMd.addEventListener("click", () => {
        if (currentThreadId) {
            window.location.href = `/api/download/md/${currentThreadId}`;
        }
    });

    btnDownloadZip.addEventListener("click", () => {
        if (currentThreadId) {
            window.location.href = `/api/download/bundle/${currentThreadId}`;
        }
    });

    btnDownloadImages.addEventListener("click", () => {
        if (currentThreadId) {
            window.location.href = `/api/download/bundle/${currentThreadId}`;
        }
    });

    // Initialize Past Blogs
    fetchPastBlogs();
});
