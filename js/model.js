// Learned from sentences written by six AI models that people marked as backed or not (RAGTruth, MIT licence), plus planted mistakes.
// FAST is for the instant check, CLOSE for when the second reader has read the sentence too. Order of the weights: see measure() and closer() in check.js.
export const FAST = { cut: 0.5, bias: -2.41, weights: [1.09, -0.21, 1.23, -0.73, 2.92, 4.48, 0.74, 4.25, 1.04, 0.29, 0.47, 0.06, -1.22, 2.48, 0.41, 0.14, 0.47, -0.12, 0.03, 1.82, 0.39] };
export const CLOSE = { cut: 0.5, bias: -1.20, weights: [0.34, -0.4, 1.56, -0.4, 2.57, 3.55, -0.0, 4.33, 1.14, 0.26, 0.42, -0.31, -1.25, 1.53, 0.15, 0.2, 0.54, -0.2, 0.07, 1.2, 0.28, -4.0, 0.8, 1.07, -0.33, 3.19, -0.3] };
