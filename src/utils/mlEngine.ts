import type {
  MLAlgorithmId,
  MLFeatureWeight,
  MLTrainRequest,
  MLTrainResult,
  RawRow,
} from '../types/data';

function toNumeric(val: unknown): number | null {
  if (val === null || val === undefined || val === '') return null;
  if (typeof val === 'number') return Number.isFinite(val) ? val : null;
  if (typeof val === 'boolean') return null;
  const str = String(val).trim();
  if (!str) return null;
  const isParenNegative = /^\(.*\)$/.test(str);
  const cleaned = str.replace(/[(),$€£¥₹%\s]/g, '').replace(/,/g, '');
  if (!cleaned || cleaned === '-' || cleaned === '.') return null;
  if (!/^[+-]?\d*(\.\d+)?([eE][+-]?\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return isParenNegative ? -Math.abs(num) : num;
}

function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffleIndices(n: number, seed = 42): number[] {
  const idx = Array.from({ length: n }, (_, i) => i);
  const rng = createRng(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [idx[i], idx[j]] = [idx[j], idx[i]];
  }
  return idx;
}

function standardizeFitTransform(
  XTrain: number[][],
  XTest: number[][]
): { trainScaled: number[][]; testScaled: number[][]; means: number[]; stds: number[] } {
  const d = XTrain[0]?.length ?? 0;
  const n = XTrain.length;
  const means = new Array<number>(d).fill(0);
  const stds = new Array<number>(d).fill(1);

  for (let j = 0; j < d; j++) {
    let sum = 0;
    for (let i = 0; i < n; i++) sum += XTrain[i][j];
    means[j] = n > 0 ? sum / n : 0;

    let sq = 0;
    for (let i = 0; i < n; i++) {
      const diff = XTrain[i][j] - means[j];
      sq += diff * diff;
    }
    const s = n > 0 ? Math.sqrt(sq / n) : 1;
    stds[j] = s > 1e-9 ? s : 1;
  }

  const scale = (rows: number[][]) =>
    rows.map((row) => row.map((v, j) => (v - means[j]) / stds[j]));

  return {
    trainScaled: scale(XTrain),
    testScaled: scale(XTest),
    means,
    stds,
  };
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = A.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivotRow = col;
    for (let r = col + 1; r < n; r++) {
      if (Math.abs(M[r][col]) > Math.abs(M[pivotRow][col])) {
        pivotRow = r;
      }
    }
    if (pivotRow !== col) {
      [M[col], M[pivotRow]] = [M[pivotRow], M[col]];
    }
    const pivot = M[col][col];
    if (Math.abs(pivot) < 1e-12) {
      M[col][col] = 1e-12;
    }
    const div = M[col][col];
    for (let j = col; j <= n; j++) {
      M[col][j] /= div;
    }
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = M[r][col];
      for (let j = col; j <= n; j++) {
        M[r][j] -= factor * M[col][j];
      }
    }
  }

  return M.map((row) => row[n]);
}

function fitLinearOrRidge(
  XTrain: number[][],
  yTrain: number[],
  alpha: number
): { intercept: number; weights: number[] } {
  const n = XTrain.length;
  const d = XTrain[0].length;
  const p = d + 1; // index 0 = bias
  const XtX = Array.from({ length: p }, () => new Array<number>(p).fill(0));
  const Xty = new Array<number>(p).fill(0);

  for (let i = 0; i < n; i++) {
    const row = [1, ...XTrain[i]];
    const yi = yTrain[i];
    for (let a = 0; a < p; a++) {
      Xty[a] += row[a] * yi;
      for (let b = a; b < p; b++) {
        XtX[a][b] += row[a] * row[b];
      }
    }
  }
  for (let a = 0; a < p; a++) {
    for (let b = 0; b < a; b++) {
      XtX[a][b] = XtX[b][a];
    }
    // Small numerical jitter on intercept, L2 penalty on weights
    XtX[a][a] += a === 0 ? 1e-8 : Math.max(alpha, 1e-6);
  }

  const theta = solveLinearSystem(XtX, Xty);
  return {
    intercept: theta[0],
    weights: theta.slice(1),
  };
}

function euclideanDistance(a: number[], b: number[]): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

function getAlgorithmLabel(alg: MLAlgorithmId): string {
  const map: Record<MLAlgorithmId, string> = {
    linear_regression: 'OLS Linear Regression',
    ridge_regression: 'Ridge Regression (L2)',
    knn_regressor: 'k-Nearest Neighbors Regressor',
    logistic_regression: 'Logistic Regression (OvR)',
    gaussian_nb: 'Gaussian Naive Bayes',
    knn_classifier: 'k-Nearest Neighbors Classifier',
    kmeans: 'K-Means Clustering (k-means++)',
  };
  return map[alg] ?? alg;
}

function extractFeatureRows(
  rows: RawRow[],
  features: string[]
): { validIndices: number[]; matrix: number[][] } {
  const validIndices: number[] = [];
  const matrix: number[][] = [];
  rows.forEach((row, idx) => {
    const parsed: number[] = [];
    for (const f of features) {
      const val = toNumeric(row[f]);
      if (val === null) return;
      parsed.push(val);
    }
    validIndices.push(idx);
    matrix.push(parsed);
  });
  return { validIndices, matrix };
}

export function trainMLModel(req: MLTrainRequest): MLTrainResult {
  if (!req.rows || req.rows.length < 8) {
    throw new Error('At least 8 rows are required to train and evaluate a machine learning model.');
  }
  if (!req.features || req.features.length === 0) {
    throw new Error('Select at least one numeric feature column.');
  }
  const testSize = Math.min(0.4, Math.max(0.1, Number(req.testSize) || 0.2));
  const id = `ml-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const trainedAt = new Date().toISOString();
  const algorithmLabel = getAlgorithmLabel(req.algorithm);

  // --- CLUSTERING ---
  if (req.task === 'clustering') {
    const { validIndices, matrix } = extractFeatureRows(req.rows, req.features);
    const droppedRows = req.rows.length - validIndices.length;
    if (matrix.length < 6) {
      throw new Error('At least 6 complete numeric rows (without missing values in selected features) are required for clustering.');
    }

    const k = Math.min(Math.max(2, Math.round(req.hyperparams?.clusters ?? 3)), Math.min(8, matrix.length - 1));
    const { trainScaled, means, stds } = standardizeFitTransform(matrix, []);
    const n = trainScaled.length;
    const d = req.features.length;
    const rng = createRng(42);

    // K-Means++ initialization
    const centroids: number[][] = [];
    const firstIdx = Math.floor(rng() * n);
    centroids.push([...trainScaled[firstIdx]]);

    while (centroids.length < k) {
      const distSq = trainScaled.map((pt) => {
        let minD = Infinity;
        for (const c of centroids) {
          const dist = euclideanDistance(pt, c);
          if (dist * dist < minD) minD = dist * dist;
        }
        return minD;
      });
      const total = distSq.reduce((a, b) => a + b, 0);
      if (total <= 0) {
        centroids.push([...trainScaled[centroids.length % n]]);
        continue;
      }
      let r = rng() * total;
      let chosen = 0;
      for (let i = 0; i < n; i++) {
        r -= distSq[i];
        if (r <= 0) {
          chosen = i;
          break;
        }
      }
      centroids.push([...trainScaled[chosen]]);
    }

    const assignments = new Array<number>(n).fill(0);
    for (let iter = 0; iter < 60; iter++) {
      let changed = false;
      for (let i = 0; i < n; i++) {
        let bestC = 0;
        let bestDist = Infinity;
        for (let c = 0; c < k; c++) {
          const dist = euclideanDistance(trainScaled[i], centroids[c]);
          if (dist < bestDist) {
            bestDist = dist;
            bestC = c;
          }
        }
        if (assignments[i] !== bestC) {
          assignments[i] = bestC;
          changed = true;
        }
      }

      const sums = Array.from({ length: k }, () => new Array<number>(d).fill(0));
      const counts = new Array<number>(k).fill(0);
      for (let i = 0; i < n; i++) {
        const c = assignments[i];
        counts[c]++;
        for (let j = 0; j < d; j++) sums[c][j] += trainScaled[i][j];
      }
      for (let c = 0; c < k; c++) {
        if (counts[c] > 0) {
          for (let j = 0; j < d; j++) centroids[c][j] = sums[c][j] / counts[c];
        }
      }
      if (!changed) break;
    }

    let inertia = 0;
    for (let i = 0; i < n; i++) {
      const dist = euclideanDistance(trainScaled[i], centroids[assignments[i]]);
      inertia += dist * dist;
    }

    // Silhouette score (cap sample size at 250 for O(N^2) responsiveness)
    const sampleStep = Math.max(1, Math.floor(n / 250));
    const sampleIdx: number[] = [];
    for (let i = 0; i < n; i += sampleStep) sampleIdx.push(i);

    let silSum = 0;
    let silCount = 0;
    for (const i of sampleIdx) {
      const ci = assignments[i];
      const clusterBuckets = new Map<number, number[]>();
      for (const j of sampleIdx) {
        if (i === j) continue;
        const cj = assignments[j];
        const dist = euclideanDistance(trainScaled[i], trainScaled[j]);
        const arr = clusterBuckets.get(cj) ?? [];
        arr.push(dist);
        clusterBuckets.set(cj, arr);
      }
      const sameDists = clusterBuckets.get(ci);
      if (!sameDists || sameDists.length === 0) continue;
      const a = sameDists.reduce((acc, v) => acc + v, 0) / sameDists.length;
      let b = Infinity;
      for (const [cj, dists] of clusterBuckets.entries()) {
        if (cj === ci || dists.length === 0) continue;
        const meanD = dists.reduce((acc, v) => acc + v, 0) / dists.length;
        if (meanD < b) b = meanD;
      }
      if (!Number.isFinite(b)) continue;
      const s = (b - a) / Math.max(a, b, 1e-9);
      silSum += s;
      silCount++;
    }
    const silhouetteScore = silCount > 0 ? Number((silSum / silCount).toFixed(4)) : 0;

    const clusters = centroids.map((cVec, cIdx) => {
      const count = assignments.filter((a) => a === cIdx).length;
      const centroid: Record<string, number> = {};
      req.features.forEach((f, j) => {
        centroid[f] = Number((cVec[j] * stds[j] + means[j]).toFixed(2));
      });
      return { cluster: cIdx + 1, count, centroid };
    });

    const xIdx = 0;
    const yIdx = d > 1 ? 1 : 0;
    const xLabel = req.features[xIdx];
    const yLabel = req.features[yIdx];
    const clusterPoints = matrix.slice(0, 400).map((row, i) => ({
      x: row[xIdx],
      y: d > 1 ? row[yIdx] : i + 1,
      cluster: assignments[i] + 1,
      xLabel,
      yLabel: d > 1 ? yLabel : 'Record Index',
    }));

    return {
      id,
      trainedAt,
      datasetName: req.datasetName,
      task: 'clustering',
      algorithm: 'kmeans',
      algorithmLabel,
      features: req.features,
      totalSamplesUsed: n,
      droppedRows,
      trainSamples: n,
      testSamples: 0,
      metrics: {
        inertia: Number(inertia.toFixed(2)),
        silhouetteScore,
      },
      clusters,
      clusterPoints,
      notes: [
        `Features standardized (z-score) prior to K-Means++ clustering with k = ${k}.`,
        droppedRows > 0
          ? `Excluded ${droppedRows} row(s) containing missing or non-numeric feature values.`
          : 'All rows contained complete numeric features.',
      ],
    };
  }

  // --- SUPERVISED TASKS (REGRESSION & CLASSIFICATION) ---
  if (!req.target) {
    throw new Error('Select a target column to train a supervised model.');
  }
  if (req.features.includes(req.target)) {
    throw new Error('Target column cannot also be included in the input features.');
  }

  // --- REGRESSION ---
  if (req.task === 'regression') {
    const XAll: number[][] = [];
    const yAll: number[] = [];
    for (const row of req.rows) {
      const targetVal = toNumeric(row[req.target]);
      if (targetVal === null) continue;
      const featRow: number[] = [];
      let valid = true;
      for (const f of req.features) {
        const fv = toNumeric(row[f]);
        if (fv === null) {
          valid = false;
          break;
        }
        featRow.push(fv);
      }
      if (valid) {
        XAll.push(featRow);
        yAll.push(targetVal);
      }
    }

    const droppedRows = req.rows.length - XAll.length;
    if (XAll.length < 8) {
      throw new Error('At least 8 complete numeric rows are required for regression training and testing.');
    }

    const shuffled = shuffleIndices(XAll.length, 42);
    const testCount = Math.max(2, Math.round(XAll.length * testSize));
    const trainCount = XAll.length - testCount;
    const trainIdx = shuffled.slice(0, trainCount);
    const testIdx = shuffled.slice(trainCount);

    const XTrainRaw = trainIdx.map((i) => XAll[i]);
    const yTrain = trainIdx.map((i) => yAll[i]);
    const XTestRaw = testIdx.map((i) => XAll[i]);
    const yTest = testIdx.map((i) => yAll[i]);

    const { trainScaled, testScaled } = standardizeFitTransform(XTrainRaw, XTestRaw);

    let yPred: number[] = [];
    let featureWeights: MLFeatureWeight[] | undefined;

    if (req.algorithm === 'linear_regression' || req.algorithm === 'ridge_regression') {
      const alpha = req.algorithm === 'ridge_regression' ? Math.max(0.01, req.hyperparams?.alpha ?? 1.0) : 1e-6;
      const model = fitLinearOrRidge(trainScaled, yTrain, alpha);
      yPred = testScaled.map((row) => {
        let sum = model.intercept;
        for (let j = 0; j < row.length; j++) sum += row[j] * model.weights[j];
        return sum;
      });
      featureWeights = req.features
        .map((f, j) => ({
          feature: f,
          weight: Number(model.weights[j].toFixed(4)),
          absWeight: Number(Math.abs(model.weights[j]).toFixed(4)),
        }))
        .sort((a, b) => b.absWeight - a.absWeight);
    } else if (req.algorithm === 'knn_regressor') {
      const k = Math.min(Math.max(1, Math.round(req.hyperparams?.k ?? 5)), trainScaled.length);
      yPred = testScaled.map((testPt) => {
        const neighbors = trainScaled
          .map((trPt, idx) => ({ dist: euclideanDistance(testPt, trPt), y: yTrain[idx] }))
          .sort((a, b) => a.dist - b.dist)
          .slice(0, k);
        const avg = neighbors.reduce((acc, nb) => acc + nb.y, 0) / neighbors.length;
        return avg;
      });
    } else {
      throw new Error(`Algorithm "${req.algorithm}" is not valid for regression.`);
    }

    const meanY = yTest.reduce((a, b) => a + b, 0) / yTest.length;
    let ssRes = 0;
    let ssTot = 0;
    let absErr = 0;
    for (let i = 0; i < yTest.length; i++) {
      const err = yTest[i] - yPred[i];
      ssRes += err * err;
      absErr += Math.abs(err);
      ssTot += Math.pow(yTest[i] - meanY, 2);
    }

    const r2 = ssTot > 0 ? 1 - ssRes / ssTot : 0;
    const rmse = Math.sqrt(ssRes / yTest.length);
    const mae = absErr / yTest.length;

    return {
      id,
      trainedAt,
      datasetName: req.datasetName,
      task: 'regression',
      algorithm: req.algorithm,
      algorithmLabel,
      features: req.features,
      target: req.target,
      totalSamplesUsed: XAll.length,
      droppedRows,
      trainSamples: trainCount,
      testSamples: testCount,
      metrics: {
        r2: Number(r2.toFixed(4)),
        rmse: Number(rmse.toFixed(4)),
        mae: Number(mae.toFixed(4)),
      },
      actualVsPredicted: yTest.slice(0, 120).map((actual, i) => ({
        index: i + 1,
        actual: Number(actual.toFixed(4)),
        predicted: Number(yPred[i].toFixed(4)),
      })),
      featureWeights,
      notes: [
        `Evaluated on held-out test split (${trainCount} train / ${testCount} test samples) with z-score standardization fit on training split only.`,
        droppedRows > 0
          ? `Excluded ${droppedRows} row(s) with missing or non-numeric values.`
          : 'No rows excluded due to missing values.',
      ],
    };
  }

  // --- CLASSIFICATION ---
  const XAll: number[][] = [];
  const yLabelsRaw: string[] = [];
  for (const row of req.rows) {
    const rawTarget = row[req.target];
    if (rawTarget === null || rawTarget === undefined || String(rawTarget).trim() === '') continue;
    const featRow: number[] = [];
    let valid = true;
    for (const f of req.features) {
      const fv = toNumeric(row[f]);
      if (fv === null) {
        valid = false;
        break;
      }
      featRow.push(fv);
    }
    if (valid) {
      XAll.push(featRow);
      yLabelsRaw.push(String(rawTarget).trim());
    }
  }

  const droppedRows = req.rows.length - XAll.length;
  const uniqueLabels = Array.from(new Set(yLabelsRaw)).sort();
  if (uniqueLabels.length < 2) {
    throw new Error('Classification target must have at least 2 distinct class values.');
  }
  if (uniqueLabels.length > 12) {
    throw new Error(`Target "${req.target}" has ${uniqueLabels.length} unique values. Choose a categorical/discrete target (2–12 classes) or switch to Regression.`);
  }
  if (XAll.length < 10) {
    throw new Error('At least 10 complete rows are required for classification training and testing.');
  }

  const labelToIdx = new Map(uniqueLabels.map((lbl, i) => [lbl, i]));
  const yAllIdx = yLabelsRaw.map((l) => labelToIdx.get(l)!);

  const shuffled = shuffleIndices(XAll.length, 42);
  const testCount = Math.max(2, Math.round(XAll.length * testSize));
  const trainCount = XAll.length - testCount;
  const trainIdx = shuffled.slice(0, trainCount);
  const testIdx = shuffled.slice(trainCount);

  const XTrainRaw = trainIdx.map((i) => XAll[i]);
  const yTrain = trainIdx.map((i) => yAllIdx[i]);
  const XTestRaw = testIdx.map((i) => XAll[i]);
  const yTest = testIdx.map((i) => yAllIdx[i]);

  const { trainScaled, testScaled } = standardizeFitTransform(XTrainRaw, XTestRaw);
  const numClasses = uniqueLabels.length;
  const d = req.features.length;

  let yPredIdx: number[] = [];
  let featureWeights: MLFeatureWeight[] | undefined;

  if (req.algorithm === 'logistic_regression') {
    const lr = 0.15;
    const epochs = 260;
    const l2 = 0.01;
    const classWeights: number[][] = [];
    const classBias: number[] = [];

    for (let c = 0; c < numClasses; c++) {
      const w = new Array<number>(d).fill(0);
      let b = 0;
      for (let ep = 0; ep < epochs; ep++) {
        const gradW = new Array<number>(d).fill(0);
        let gradB = 0;
        for (let i = 0; i < trainScaled.length; i++) {
          let z = b;
          for (let j = 0; j < d; j++) z += w[j] * trainScaled[i][j];
          const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
          const yBin = yTrain[i] === c ? 1 : 0;
          const err = p - yBin;
          gradB += err;
          for (let j = 0; j < d; j++) gradW[j] += err * trainScaled[i][j];
        }
        b -= (lr * gradB) / trainScaled.length;
        for (let j = 0; j < d; j++) {
          w[j] -= lr * (gradW[j] / trainScaled.length + l2 * w[j]);
        }
      }
      classWeights.push(w);
      classBias.push(b);
    }

    yPredIdx = testScaled.map((pt) => {
      let bestC = 0;
      let bestScore = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        let z = classBias[c];
        for (let j = 0; j < d; j++) z += classWeights[c][j] * pt[j];
        const p = 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
        if (p > bestScore) {
          bestScore = p;
          bestC = c;
        }
      }
      return bestC;
    });

    featureWeights = req.features
      .map((f, j) => {
        const w =
          numClasses === 2
            ? classWeights[1][j]
            : classWeights.reduce((acc, cw) => acc + Math.abs(cw[j]), 0) / numClasses;
        return {
          feature: f,
          weight: Number(w.toFixed(4)),
          absWeight: Number(Math.abs(w).toFixed(4)),
        };
      })
      .sort((a, b) => b.absWeight - a.absWeight);
  } else if (req.algorithm === 'gaussian_nb') {
    const priors = new Array<number>(numClasses).fill(0);
    const classMeans = Array.from({ length: numClasses }, () => new Array<number>(d).fill(0));
    const classVars = Array.from({ length: numClasses }, () => new Array<number>(d).fill(1));

    for (let c = 0; c < numClasses; c++) {
      const pts = trainScaled.filter((_, i) => yTrain[i] === c);
      priors[c] = pts.length / trainScaled.length;
      if (pts.length === 0) continue;
      for (let j = 0; j < d; j++) {
        const mean = pts.reduce((acc, p) => acc + p[j], 0) / pts.length;
        const v = pts.reduce((acc, p) => acc + Math.pow(p[j] - mean, 2), 0) / pts.length;
        classMeans[c][j] = mean;
        classVars[c][j] = Math.max(v, 1e-4);
      }
    }

    yPredIdx = testScaled.map((pt) => {
      let bestC = 0;
      let bestLogP = -Infinity;
      for (let c = 0; c < numClasses; c++) {
        if (priors[c] === 0) continue;
        let logP = Math.log(priors[c]);
        for (let j = 0; j < d; j++) {
          const v = classVars[c][j];
          const diff = pt[j] - classMeans[c][j];
          logP += -0.5 * Math.log(2 * Math.PI * v) - (diff * diff) / (2 * v);
        }
        if (logP > bestLogP) {
          bestLogP = logP;
          bestC = c;
        }
      }
      return bestC;
    });
  } else if (req.algorithm === 'knn_classifier') {
    const k = Math.min(Math.max(1, Math.round(req.hyperparams?.k ?? 5)), trainScaled.length);
    yPredIdx = testScaled.map((pt) => {
      const neighbors = trainScaled
        .map((trPt, idx) => ({ dist: euclideanDistance(pt, trPt), label: yTrain[idx] }))
        .sort((a, b) => a.dist - b.dist)
        .slice(0, k);
      const votes = new Array<number>(numClasses).fill(0);
      for (const nb of neighbors) votes[nb.label] += 1;
      let bestC = 0;
      for (let c = 1; c < numClasses; c++) {
        if (votes[c] > votes[bestC]) bestC = c;
      }
      return bestC;
    });
  } else {
    throw new Error(`Algorithm "${req.algorithm}" is not valid for classification.`);
  }

  // Confusion Matrix & Macro Metrics
  const cm = Array.from({ length: numClasses }, () => new Array<number>(numClasses).fill(0));
  let correct = 0;
  for (let i = 0; i < yTest.length; i++) {
    cm[yTest[i]][yPredIdx[i]] += 1;
    if (yTest[i] === yPredIdx[i]) correct += 1;
  }

  let precSum = 0;
  let recSum = 0;
  let f1Sum = 0;
  let activeClasses = 0;
  for (let c = 0; c < numClasses; c++) {
    const tp = cm[c][c];
    let fp = 0;
    let fn = 0;
    for (let r = 0; r < numClasses; r++) {
      if (r !== c) {
        fp += cm[r][c];
        fn += cm[c][r];
      }
    }
    if (tp + fn === 0 && tp + fp === 0) continue;
    activeClasses++;
    const p = tp + fp > 0 ? tp / (tp + fp) : 0;
    const r = tp + fn > 0 ? tp / (tp + fn) : 0;
    const f1 = p + r > 0 ? (2 * p * r) / (p + r) : 0;
    precSum += p;
    recSum += r;
    f1Sum += f1;
  }

  const accuracy = correct / yTest.length;
  const precision = activeClasses > 0 ? precSum / activeClasses : 0;
  const recall = activeClasses > 0 ? recSum / activeClasses : 0;
  const f1 = activeClasses > 0 ? f1Sum / activeClasses : 0;

  return {
    id,
    trainedAt,
    datasetName: req.datasetName,
    task: 'classification',
    algorithm: req.algorithm,
    algorithmLabel,
    features: req.features,
    target: req.target,
    totalSamplesUsed: XAll.length,
    droppedRows,
    trainSamples: trainCount,
    testSamples: testCount,
    metrics: {
      accuracy: Number(accuracy.toFixed(4)),
      precision: Number(precision.toFixed(4)),
      recall: Number(recall.toFixed(4)),
      f1: Number(f1.toFixed(4)),
    },
    confusionMatrix: {
      labels: uniqueLabels,
      matrix: cm,
    },
    featureWeights,
    notes: [
      `Evaluated on held-out test split (${trainCount} train / ${testCount} test samples) across ${numClasses} classes.`,
      droppedRows > 0
        ? `Excluded ${droppedRows} row(s) containing missing values.`
        : 'All rows contained complete features and target labels.',
    ],
  };
}
