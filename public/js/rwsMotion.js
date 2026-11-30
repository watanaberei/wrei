///////////////////////// START public/js/rwsMotion.js (NEW FILE) /////////////////////////
// NEW FILE: public/js/rwsMotion.js
// Purpose : Shared motion behaviour for every staggered transition on the site.
//           ON  -> elements enter left to right: rise 50% of their height, fade 0 -> 100%.
//           OFF -> elements leave right to left: drop 50% of their height, fade 100 -> 0%.
//           Timing (duration, step, cap, easing, distance) comes from RwsGlobal.values.motion.
//           Uses the browser's built-in Web Animations API (no library).
// Usage   : await RwsMotion.stagger({ elements: chipEls, direction: 'on' });
//           await RwsMotion.stagger({ elements: cardEls, direction: 'off', label: 'cards' });

// RwsMotion -> modular object with ONE function: stagger(config)
const RwsMotion = {
  stagger(config) {
    const FILE = 'rwsMotion.js';
    const motion = RwsGlobal.values.motion;
    const direction = config.direction === 'off' ? 'off' : 'on';
    const label = config.label || 'elements';

    // ---------------------------------------------------------------
    // 1. Collect elements that can actually be measured (skip hidden ones)
    // ---------------------------------------------------------------
    const measured = Array.from(config.elements || [])
      .filter((element) => element && element.isConnected)
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .filter((item) => item.rect.width > 0 || item.rect.height > 0);

    if (!measured.length) {
      RwsLog.log(FILE, `Stagger ${direction} skipped: no visible ${label}`);
      return Promise.resolve();
    }

    // ---------------------------------------------------------------
    // 2. Order by screen position: left -> right (ties: top -> bottom).
    //    OFF reverses it, so elements leave right -> left.
    // ---------------------------------------------------------------
    measured.sort((a, b) => (a.rect.left - b.rect.left) || (a.rect.top - b.rect.top));
    if (direction === 'off') measured.reverse();

    // ---------------------------------------------------------------
    // 3. Timing. Step between elements is capped so long lists still
    //    finish starting within staggerMaxSpreadMs.
    // ---------------------------------------------------------------
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const count = measured.length;
    const step = reduceMotion || count < 2
      ? 0
      : Math.min(motion.staggerStepMs, motion.staggerMaxSpreadMs / (count - 1));
    const duration = reduceMotion ? 0 : motion.durationMs;
    const offset = `translateY(${motion.offsetPercent}%)`;

    // ON: from (down 50%, transparent) to (in place, opaque)
    // OFF: from (in place, opaque) to (down 50%, transparent)
    const keyframes = direction === 'on'
      ? [{ opacity: 0, transform: offset }, { opacity: 1, transform: 'translateY(0)' }]
      : [{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: offset }];

    RwsLog.log(FILE, `Stagger ${direction} start: ${count} ${label}`, {
      order: direction === 'on' ? 'left -> right' : 'right -> left',
      durationMs: duration,
      stepMs: Math.round(step),
      totalMs: Math.round(duration + step * (count - 1))
    });

    // ---------------------------------------------------------------
    // 4. Run one animation per element
    // ---------------------------------------------------------------
    const finishedList = measured.map((item, index) => {
      // Stop anything still running on this element (fast repeated clicks)
      item.element.getAnimations().forEach((running) => running.cancel());

      const animation = item.element.animate(keyframes, {
        duration: duration,
        delay: index * step,
        easing: motion.easing,
        fill: 'both' // hold the start state during the delay and the end state after
      });

      return animation.finished
        .then(() => {
          // ON ends visible anyway, so drop the held state to free the element.
          // OFF keeps its held (hidden) state until the caller hides the element.
          if (direction === 'on') animation.cancel();
        })
        .catch(() => {
          // Cancelled by a newer transition: nothing to do
        });
    });

    return Promise.all(finishedList).then(() => {
      RwsLog.log(FILE, `Stagger ${direction} done: ${count} ${label}`);
    });
  }
};

window.RwsMotion = RwsMotion;
RwsLog.log('rwsMotion.js', 'RwsMotion module loaded');
///////////////////////// END public/js/rwsMotion.js (NEW FILE) /////////////////////////
