// Loaded before vendor/mathjax/tex-svg.js. Text arrives after page load (i18n), so typesetting
// is triggered by shell.js rather than at startup. SVG output needs no font files: works offline.
window.MathJax = {
  tex: { inlineMath: [['$', '$'], ['\\(', '\\)']] },
  svg: { fontCache: 'global' },
  startup: { typeset: false },
};
