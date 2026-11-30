///////////////////////// START public/js/rwsLog.js (NEW FILE) /////////////////////////
// NEW FILE: public/js/rwsLog.js
// Purpose : Shared console logger. Every message is prefixed with the calling
//           file name and line number, e.g. "[rwsCanvas.js:42] Pan started".
// Usage   : RwsLog.log('rwsCanvas.js', 'Pan started', { x, y });

// RwsLog -> modular object with ONE function: log(fileName, message, data)
const RwsLog = {
  log(fileName, message, data) {
    // Read the call stack and find the first frame that is NOT this logger,
    // which is the line that called RwsLog.log(...)
    const stackLines = (new Error().stack || '').split('\n');
    const callerLine = stackLines.find((line) => /:\d+:\d+/.test(line) && line.indexOf('rwsLog.js') === -1) || '';
    const match = callerLine.match(/:(\d+):\d+\)?\s*$/);
    const lineNumber = match ? match[1] : '?';
    const prefix = `[${fileName}:${lineNumber}]`;

    // Print with or without the data payload
    if (data === undefined) console.log(prefix, message);
    else console.log(prefix, message, data);
  }
};

window.RwsLog = RwsLog;
RwsLog.log('rwsLog.js', 'RwsLog module loaded');
///////////////////////// END public/js/rwsLog.js (NEW FILE) /////////////////////////
