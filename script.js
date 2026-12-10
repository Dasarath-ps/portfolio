// Conditionally load popover polyfill only when native Popover API is unavailable
if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
  import("https://unpkg.com/@oddbird/popover-polyfill@latest/dist/popover.min.js").catch(() => {});
}

/* ==========================================================================
   1. Two-State Color Scheme Toggle (follows dark-mode-toggle guidance)
   ========================================================================== */
const STORAGE_KEY = "color-scheme";
const colorMeta = document.querySelector('meta[name="color-scheme"]');
const themeToggle = document.getElementById("theme-toggle");
const darkMedia = window.matchMedia("(prefers-color-scheme: dark)");

function getStoredScheme() {
  try {
    const val = localStorage.getItem(STORAGE_KEY);
    return val === "light" || val === "dark" ? val : null;
  } catch {
    return null;
  }
}

function getSystemScheme() {
  return darkMedia.matches ? "dark" : "light";
}

function applyScheme(stored) {
  if (!colorMeta) return;
  colorMeta.content = stored ?? "light dark";
}

if (themeToggle) {
  themeToggle.addEventListener("click", () => {
    const currentRendered = getStoredScheme() ?? getSystemScheme();
    const target = currentRendered === "dark" ? "light" : "dark";
    const system = getSystemScheme();

    if (target === system) {
      try {
        localStorage.removeItem(STORAGE_KEY);
      } catch {}
      applyScheme(null);
    } else {
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch {}
      applyScheme(target);
    }
  });
}

window.addEventListener("storage", (event) => {
  if (event.key === STORAGE_KEY) {
    applyScheme(getStoredScheme());
  }
});

darkMedia.addEventListener("change", () => {
  // Keep any explicit user override; re-sync only if following system default
  if (!getStoredScheme()) {
    applyScheme(null);
  }
});

/* ==========================================================================
   2. Responsive Site Navigation (follows navbar guidance)
   ========================================================================== */
const siteHeader = document.getElementById("site-header");
const headerInner = siteHeader?.querySelector(".header-inner");
const menuButton = siteHeader?.querySelector(".menu-button");
const siteMenu = document.getElementById("site-menu");

if (siteHeader && headerInner && menuButton && siteMenu) {
  let lastHeaderWidth = 0;

  const updateNavLayout = (force = false) => {
    const currentWidth = headerInner.clientWidth;
    const wasWide = siteHeader.classList.contains("is-wide");

    // While collapsed, only re-measure when width grows (or forced) to prevent layout thrash
    if (!force && !wasWide && currentWidth <= lastHeaderWidth) {
      lastHeaderWidth = currentWidth;
      return;
    }
    lastHeaderWidth = currentWidth;

    const wasOpen = !wasWide && siteMenu.matches(":popover-open");

    siteHeader.classList.add("is-measuring", "is-wide");
    siteMenu.removeAttribute("popover");

    const fitsInline = headerInner.scrollWidth <= headerInner.clientWidth;

    if (!fitsInline) {
      siteHeader.classList.remove("is-wide");
      siteMenu.setAttribute("popover", "auto");
      if (wasOpen) {
        try {
          siteMenu.showPopover();
        } catch {}
      }
    }

    requestAnimationFrame(() => {
      siteHeader.classList.remove("is-measuring");
    });
  };

  siteMenu.addEventListener("toggle", (event) => {
    menuButton.setAttribute("aria-expanded", String(event.newState === "open"));
  });

  // Close mobile popover when an anchor link inside it is activated
  siteMenu.addEventListener("click", (event) => {
    const link = event.target.closest("a[href]");
    if (link && !siteHeader.classList.contains("is-wide") && siteMenu.matches(":popover-open")) {
      try {
        siteMenu.hidePopover();
      } catch {}
    }
  });

  const navObserver = new ResizeObserver(() => {
    updateNavLayout(false);
  });
  navObserver.observe(siteHeader);
  navObserver.observe(siteMenu);

  if (document.fonts?.ready) {
    document.fonts.ready.then(() => updateNavLayout(true));
  }
  updateNavLayout(true);
}

/* ==========================================================================
   3. Active Section Indicator (aria-current="page")
   ========================================================================== */
const navLinks = Array.from(document.querySelectorAll('#site-menu a[href^="#"]'));
const sections = navLinks
  .map((link) => {
    const id = link.getAttribute("href")?.slice(1);
    return id ? document.getElementById(id) : null;
  })
  .filter(Boolean);

function setActiveNav(id) {
  for (const link of navLinks) {
    const matches = link.getAttribute("href") === `#${id}`;
    if (matches) {
      link.setAttribute("aria-current", "page");
    } else {
      link.removeAttribute("aria-current");
    }
  }
}

if (sections.length > 0) {
  setActiveNav(sections[0].id);
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      const visible = entries
        .filter((entry) => entry.isIntersecting)
        .sort((a, b) => b.intersectionRatio - a.intersectionRatio);
      if (visible.length > 0) {
        setActiveNav(visible[0].target.id);
      }
    },
    { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.4] }
  );

  for (const section of sections) {
    sectionObserver.observe(section);
  }
}

/* ==========================================================================
   4. Project Filtering (with View Transitions progressive enhancement)
   ========================================================================== */
const filterButtons = Array.from(document.querySelectorAll(".filter-btn"));
const projectCards = Array.from(document.querySelectorAll(".project-card"));
const filterStatus = document.getElementById("filter-status");
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

function applyProjectFilter(filter) {
  let visibleCount = 0;

  for (const card of projectCards) {
    const categories = (card.dataset.categories ?? "").split(/\s+/);
    const shouldShow = filter === "all" || categories.includes(filter);
    card.hidden = !shouldShow;
    if (shouldShow) visibleCount += 1;
  }

  for (const btn of filterButtons) {
    btn.setAttribute("aria-pressed", String(btn.dataset.filter === filter));
  }

  if (filterStatus) {
    filterStatus.textContent = `Showing ${visibleCount} ${visibleCount === 1 ? "project" : "projects"}.`;
  }
}

for (const btn of filterButtons) {
  btn.addEventListener("click", () => {
    const filter = btn.dataset.filter ?? "all";
    const update = () => applyProjectFilter(filter);

    if (typeof document.startViewTransition === "function" && !reducedMotionQuery.matches) {
      document.startViewTransition(update);
    } else {
      update();
    }
  });
}

/* ==========================================================================
   5. Native <dialog> Project Details Modal
   ========================================================================== */
const PROJECTS = {
  mentorhub: {
    type: "Full-Stack Platform",
    title: "MentorHub",
    summary:
      "A mentorship platform featuring separate experiences for mentees, mentors, and administrators, built with a React frontend, FastAPI backend, and MongoDB persistence.",
    highlights: [
      "Developing a mentorship platform with separate mentee, mentor, and administrator experiences, including sign-in flows and mentor profile discovery.",
      "Integrated a React frontend with FastAPI endpoints and MongoDB-backed data; built an administrator workflow to review pending mentor profiles."
    ],
    tags: ["React", "Vite", "Tailwind CSS", "FastAPI", "MongoDB"],
    hasGithub: true
  },
  "expense-tracker": {
    type: "Full-Stack Web App",
    title: "Expense Tracker",
    summary:
      "A responsive personal finance tracking application connecting a React client to an Express.js REST backend and MongoDB persistence with JWT authentication and ApexCharts visualizations.",
    highlights: [
      "Built a responsive expense-tracking application with user authentication and a React interface for managing personal financial records.",
      "Connected the client to an Express backend and MongoDB persistence, using JWT-based authentication and ApexCharts to present expense summaries."
    ],
    tags: ["React", "Vite", "Node.js", "Express.js", "MongoDB", "Mongoose", "JWT", "ApexCharts"],
    hasGithub: true
  },
  cameo2026: {
    type: "Event Registration System",
    title: "CAMEO2026 Event Registration Website",
    summary:
      "An event registration web application handling participant and team validation, MySQL-backed registration records, and payment/QR-proof submission workflows.",
    highlights: [
      "Developing an event-registration workflow with participant and team validation, database-backed registration records, and payment/QR-proof handling."
    ],
    tags: ["PHP", "MySQL", "HTML", "CSS", "JavaScript"],
    hasGithub: false
  },
  "hand-tracking": {
    type: "Computer Vision Prototypes",
    title: "Python Hand-Tracking Projects",
    summary:
      "Interactive Python prototypes utilizing live webcam hand-tracking input for gesture-driven applications (FingerCounting and SnakeGame).",
    highlights: [
      "Built webcam-based prototypes for counting raised fingers (FingerCounting) and controlling a Snake game with hand-tracking input (SnakeGame)."
    ],
    tags: ["Python", "Webcam Input", "Hand Tracking", "FingerCounting", "SnakeGame"],
    hasGithub: false
  }
};

const projectDialog = document.getElementById("project-dialog");
const dialogType = document.getElementById("dialog-type");
const dialogTitle = document.getElementById("dialog-title");
const dialogSummary = document.getElementById("dialog-summary");
const dialogHighlights = document.getElementById("dialog-highlights");
const dialogTags = document.getElementById("dialog-tags");
const dialogGithub = document.getElementById("dialog-github");
const dialogClose = document.getElementById("dialog-close");
const dialogDone = document.getElementById("dialog-done");

function openProjectDialog(projectId) {
  const data = PROJECTS[projectId];
  if (!data || !projectDialog) return;

  dialogType.textContent = data.type;
  dialogTitle.textContent = data.title;
  dialogSummary.textContent = data.summary;

  dialogHighlights.replaceChildren(
    ...data.highlights.map((item) => {
      const li = document.createElement("li");
      li.textContent = item;
      return li;
    })
  );

  dialogTags.replaceChildren(
    ...data.tags.map((tag) => {
      const li = document.createElement("li");
      li.textContent = tag;
      return li;
    })
  );

  dialogGithub.hidden = !data.hasGithub;
  projectDialog.showModal();
}

for (const btn of document.querySelectorAll(".project-detail-btn")) {
  btn.addEventListener("click", () => {
    openProjectDialog(btn.dataset.project);
  });
}

dialogClose?.addEventListener("click", () => projectDialog?.close());
dialogDone?.addEventListener("click", () => projectDialog?.close());

projectDialog?.addEventListener("click", (event) => {
  if (event.target === projectDialog) {
    projectDialog.close();
  }
});

/* ==========================================================================
   6. Copy Email & Contact Form Composer
   ========================================================================== */
const copyEmailBtn = document.getElementById("copy-email-btn");
const copyStatus = document.getElementById("copy-status");
const EMAIL_ADDRESS = "dhasarathps@gmail.com";

copyEmailBtn?.addEventListener("click", async () => {
  try {
    await navigator.clipboard.writeText(EMAIL_ADDRESS);
    if (copyStatus) copyStatus.textContent = "Email address copied to clipboard.";
  } catch {
    if (copyStatus) copyStatus.textContent = `Email: ${EMAIL_ADDRESS}`;
  }
});

const contactForm = document.getElementById("contact-form");
const formFeedback = document.getElementById("form-feedback");

contactForm?.addEventListener("submit", (event) => {
  event.preventDefault();

  const nameInput = document.getElementById("sender-name");
  const emailInput = document.getElementById("sender-email");
  const msgInput = document.getElementById("sender-message");

  const inputs = [nameInput, emailInput, msgInput];
  for (const input of inputs) {
    input?.removeAttribute("aria-invalid");
  }

  const name = nameInput?.value.trim() ?? "";
  const email = emailInput?.value.trim() ?? "";
  const message = msgInput?.value.trim() ?? "";

  if (!name) {
    nameInput?.setAttribute("aria-invalid", "true");
    nameInput?.focus();
    if (formFeedback) {
      formFeedback.textContent = "Please enter your name.";
      formFeedback.classList.add("is-error");
    }
    return;
  }

  if (!email || !emailInput?.checkValidity()) {
    emailInput?.setAttribute("aria-invalid", "true");
    emailInput?.focus();
    if (formFeedback) {
      formFeedback.textContent = "Please enter a valid email address.";
      formFeedback.classList.add("is-error");
    }
    return;
  }

  if (!message) {
    msgInput?.setAttribute("aria-invalid", "true");
    msgInput?.focus();
    if (formFeedback) {
      formFeedback.textContent = "Please enter a message.";
      formFeedback.classList.add("is-error");
    }
    return;
  }

  if (formFeedback) {
    formFeedback.textContent = "Opening your email client with a drafted message…";
    formFeedback.classList.remove("is-error");
  }

  const subject = encodeURIComponent(`Portfolio Inquiry from ${name}`);
  const body = encodeURIComponent(`Hi Dasarath,\n\n${message}\n\nFrom: ${name} (${email})`);
  window.location.href = `mailto:${EMAIL_ADDRESS}?subject=${subject}&body=${body}`;
});
