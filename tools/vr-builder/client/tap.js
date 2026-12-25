// Hands every bit of sound from the microphone to mic.js
registerProcessor("tap", class extends AudioWorkletProcessor { process(inputs) { if (inputs[0][0]) this.port.postMessage(inputs[0][0].slice()); return true; } });
