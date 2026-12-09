import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BrainCircuit,
  Play,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import type {
  MLAlgorithmId,
  MLTaskType,
  MLTrainResult,
  ParsedDataset,
} from '../types/data';
import { formatNumber } from '../utils/formatters';
import { apiRequest } from '../utils/apiClient';

interface MachineLearningSectionProps {
  dataset: ParsedDataset;
  defaultTestSplit: number;
  mlResults: MLTrainResult[];
  onModelTrained: (result: MLTrainResult) => void;
  onClearModels: () => void;
}

const ALGORITHMS_BY_TASK: Record<MLTaskType, Array<{ id: MLAlgorithmId; label: string }>> = {
  regression: [
    { id: 'linear_regression', label: 'OLS Linear Regression' },
    { id: 'ridge_regression', label: 'Ridge Regression (L2)' },
    { id: 'knn_regressor', label: 'k-Nearest Neighbors Regressor' },
  ],
  classification: [
    { id: 'logistic_regression', label: 'Logistic Regression (OvR)' },
    { id: 'gaussian_nb', label: 'Gaussian Naive Bayes' },
    { id: 'knn_classifier', label: 'k-Nearest Neighbors Classifier' },
  ],
  clustering: [{ id: 'kmeans', label: 'K-Means Clustering (k-means++)' }],
};

const CLUSTER_COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EC4899', '#8B5CF6', '#06B6D4', '#84CC16', '#EF4444'];

export const MachineLearningSection: React.FC<MachineLearningSectionProps> = ({
  dataset,
  defaultTestSplit,
  mlResults,
  onModelTrained,
  onClearModels,
}) => {
  const numericCols = useMemo(
    () => dataset.columns.filter((c) => c.type === 'number' || c.type === 'currency').map((c) => c.name),
    [dataset.columns]
  );

  const classificationTargets = useMemo(
    () =>
      dataset.columns
        .filter((c) => c.uniqueCount >= 2 && c.uniqueCount <= 12)
        .map((c) => c.name),
    [dataset.columns]
  );

  const initialTask: MLTaskType =
    numericCols.length >= 2
      ? 'regression'
      : classificationTargets.length > 0 && numericCols.length >= 1
        ? 'classification'
        : 'clustering';

  const [task, setTask] = useState<MLTaskType>(initialTask);
  const [algorithm, setAlgorithm] = useState<MLAlgorithmId>(ALGORITHMS_BY_TASK[initialTask][0].id);
  const [target, setTarget] = useState<string>(
    initialTask === 'regression'
      ? numericCols[numericCols.length - 1] ?? ''
      : classificationTargets[0] ?? ''
  );
  const [selectedFeatures, setSelectedFeatures] = useState<string[]>(() =>
    numericCols.filter((c) => c !== (numericCols[numericCols.length - 1] ?? '')).slice(0, 5)
  );
  const [testSize, setTestSize] = useState<number>(defaultTestSplit);
  const [kParam, setKParam] = useState<number>(5);
  const [alphaParam, setAlphaParam] = useState<number>(1.0);
  const [clustersParam, setClustersParam] = useState<number>(3);

  const [isTraining, setIsTraining] = useState(false);
  const [trainError, setTrainError] = useState<string | null>(null);
  const [activeResultId, setActiveResultId] = useState<string | null>(null);

  const availableTargets = task === 'regression' ? numericCols : task === 'classification' ? classificationTargets : [];
  const effectiveTarget =
    task === 'clustering'
      ? ''
      : availableTargets.includes(target)
        ? target
        : availableTargets[0] ?? '';

  const validFeatures = selectedFeatures.filter(
    (f) => numericCols.includes(f) && f !== effectiveTarget
  );

  const handleTaskChange = (nextTask: MLTaskType) => {
    setTask(nextTask);
    setAlgorithm(ALGORITHMS_BY_TASK[nextTask][0].id);
    setTrainError(null);
    if (nextTask === 'regression') {
      const tgt = numericCols[numericCols.length - 1] ?? '';
      setTarget(tgt);
      setSelectedFeatures(numericCols.filter((c) => c !== tgt).slice(0, 6));
    } else if (nextTask === 'classification') {
      const tgt = classificationTargets[classificationTargets.length - 1] ?? classificationTargets[0] ?? '';
      setTarget(tgt);
      setSelectedFeatures(numericCols.filter((c) => c !== tgt).slice(0, 6));
    } else {
      setTarget('');
      setSelectedFeatures(numericCols.slice(0, 6));
    }
  };

  const toggleFeature = (col: string) => {
    setSelectedFeatures((prev) =>
      prev.includes(col) ? prev.filter((c) => c !== col) : [...prev, col]
    );
  };

  const handleTrain = async () => {
    setIsTraining(true);
    setTrainError(null);
    try {
      const data = await apiRequest<{ result?: MLTrainResult }>('/api/ml/train', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          datasetName: dataset.fileName,
          task,
          algorithm,
          features: validFeatures,
          target: task === 'clustering' ? undefined : effectiveTarget,
          testSize,
          hyperparams: {
            k: kParam,
            alpha: alphaParam,
            clusters: clustersParam,
          },
          rows: dataset.rows.slice(0, 5000),
        }),
      });
      if (!data.result) {
        throw new Error('Backend did not return trained model metrics.');
      }
      onModelTrained(data.result);
      setActiveResultId(data.result.id);
    } catch (err) {
      setTrainError(err instanceof Error ? err.message : 'Unable to train model.');
    } finally {
      setIsTraining(false);
    }
  };

  const datasetResults = mlResults.filter((r) => r.datasetName === dataset.fileName);
  const currentResult =
    datasetResults.find((r) => r.id === activeResultId) ?? datasetResults[0] ?? null;

  const tooltipStyle = {
    backgroundColor: 'var(--tooltip-bg)',
    borderColor: 'var(--tooltip-border)',
    borderRadius: '8px',
    color: 'var(--tooltip-text)',
    fontSize: '12px',
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="dm-card p-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/12 text-amber-500">
              <BrainCircuit className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-lg font-semibold text-[var(--text-primary)]">
                Machine Learning Lab
              </h1>
              <p className="text-xs text-[var(--text-secondary)]">
                Train and evaluate real Regression, Classification, and K-Means Clustering models on your Node/TypeScript backend (`POST /api/ml/train`).
              </p>
            </div>
          </div>

          <span className="rounded-full border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-3 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
            Engine: Node.js / TypeScript ML
          </span>
        </div>

        {/* Visual Pipeline Strip */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--border-subtle)] pt-4 text-[11px] text-[var(--text-muted)]">
          {[
            '1. Complete Numeric Rows',
            task === 'clustering' ? '2. K-Means++ Init' : `2. ${Math.round((1 - testSize) * 100)}/${Math.round(testSize * 100)} Split`,
            '3. Z-Score Scaling (Train Only)',
            '4. Held-Out Metric Evaluation',
          ].map((step, i) => (
            <span
              key={step}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)]/70 px-2.5 py-1 font-mono"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              <span>{step}</span>
              {i < 3 && <span className="sr-only">then</span>}
            </span>
          ))}
        </div>
      </div>

      {/* Training Configurator */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="dm-card p-6 lg:col-span-5 space-y-5">
          <div className="flex items-center gap-2 text-sm font-semibold text-[var(--text-primary)]">
            <SlidersHorizontal className="h-4 w-4 text-blue-500" />
            <span>Experiment Configuration</span>
          </div>

          {/* Task Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              ML Task
            </label>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg bg-[var(--bg-elevated)] p-1">
              {(['regression', 'classification', 'clustering'] as MLTaskType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => handleTaskChange(t)}
                  className={`rounded-md py-1.5 text-xs font-medium capitalize transition-colors cursor-pointer ${
                    task === t
                      ? 'bg-blue-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          {/* Algorithm Selector */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Algorithm
            </label>
            <select
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as MLAlgorithmId)}
              className="dm-input w-full rounded-lg px-3 py-2 text-xs"
            >
              {ALGORITHMS_BY_TASK[task].map((alg) => (
                <option key={alg.id} value={alg.id}>
                  {alg.label}
                </option>
              ))}
            </select>
          </div>

          {/* Target Column */}
          {task !== 'clustering' && (
            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
                Target Column ({task === 'regression' ? 'Numeric' : '2–12 Classes'})
              </label>
              {availableTargets.length > 0 ? (
                <select
                  value={effectiveTarget}
                  onChange={(e) => setTarget(e.target.value)}
                  className="dm-input w-full rounded-lg px-3 py-2 text-xs"
                >
                  {availableTargets.map((col) => (
                    <option key={col} value={col}>
                      {col}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-2.5 text-xs text-amber-500">
                  No eligible target column found for {task} in this dataset.
                </p>
              )}
            </div>
          )}

          {/* Train-Test Split or Clusters */}
          {task !== 'clustering' ? (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Train / Test Split</span>
                <span className="font-mono text-[var(--text-primary)]">
                  {Math.round((1 - testSize) * 100)}% / {Math.round(testSize * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.4}
                step={0.05}
                value={testSize}
                onChange={(e) => setTestSize(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          ) : (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Number of Clusters (k)</span>
                <span className="font-mono text-[var(--text-primary)]">{clustersParam}</span>
              </div>
              <input
                type="range"
                min={2}
                max={8}
                step={1}
                value={clustersParam}
                onChange={(e) => setClustersParam(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          {/* Hyperparameters */}
          {(algorithm === 'knn_regressor' || algorithm === 'knn_classifier') && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">Neighbors (k)</span>
                <span className="font-mono text-[var(--text-primary)]">{kParam}</span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                step={1}
                value={kParam}
                onChange={(e) => setKParam(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          {algorithm === 'ridge_regression' && (
            <div>
              <div className="mb-1 flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">L2 Alpha Penalty</span>
                <span className="font-mono text-[var(--text-primary)]">{alphaParam}</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={10}
                step={0.1}
                value={alphaParam}
                onChange={(e) => setAlphaParam(Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </div>
          )}

          {/* Feature Selection */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-[var(--text-secondary)]">
              Numeric Input Features ({validFeatures.length} selected)
            </label>
            <div className="max-h-40 overflow-y-auto rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-elevated)] p-2.5 space-y-1.5">
              {numericCols.filter((c) => c !== effectiveTarget).length === 0 ? (
                <p className="text-xs text-[var(--text-muted)]">No numeric feature columns available.</p>
              ) : (
                numericCols
                  .filter((c) => c !== effectiveTarget)
                  .map((col) => (
                    <label key={col} className="flex items-center gap-2 text-xs text-[var(--text-primary)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={validFeatures.includes(col)}
                        onChange={() => toggleFeature(col)}
                        className="rounded accent-blue-600"
                      />
                      <span>{col}</span>
                    </label>
                  ))
              )}
            </div>
          </div>

          {trainError && (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-400">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              <span>{trainError}</span>
            </div>
          )}

          <button
            type="button"
            disabled={isTraining || validFeatures.length === 0 || (task !== 'clustering' && !effectiveTarget)}
            onClick={handleTrain}
            className="dm-btn-primary inline-flex w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold disabled:opacity-40 cursor-pointer"
          >
            {isTraining ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
            <span>{isTraining ? 'Training on Backend...' : 'Train & Evaluate Model'}</span>
          </button>
        </div>

        {/* Results Panel */}
        <div className="space-y-6 lg:col-span-7">
          {!currentResult ? (
            <div className="dm-card flex h-full min-h-[380px] flex-col items-center justify-center p-8 text-center">
              <BrainCircuit className="h-10 w-10 text-blue-500/70" />
              <h2 className="mt-3 font-display text-base font-semibold text-[var(--text-primary)]">
                Ready to Train a Model
              </h2>
              <p className="mt-1.5 max-w-md text-xs leading-relaxed text-[var(--text-secondary)]">
                Select a task, target, and numeric features on the left, then click &ldquo;Train &amp; Evaluate Model&rdquo;. Models are trained server-side with z-score scaling and evaluated strictly on held-out test records.
              </p>
            </div>
          ) : (
            <>
              {/* Appropriate Evaluation Metrics Only */}
              <div className="dm-card p-6">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
                  <div>
                    <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase text-emerald-500">
                      <CheckCircle2 className="h-3 w-3" />
                      Trained on Backend
                    </span>
                    <h2 className="mt-0.5 font-display text-base font-semibold text-[var(--text-primary)]">
                      {currentResult.algorithmLabel}
                    </h2>
                    <p className="text-xs text-[var(--text-secondary)]">
                      {currentResult.task === 'clustering'
                        ? `${currentResult.totalSamplesUsed} samples clustered across ${currentResult.features.length} features`
                        : `Target: ${currentResult.target} · ${currentResult.trainSamples} train / ${currentResult.testSamples} test`}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {currentResult.task === 'regression' && (
                    <>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">R² Score</p>
                        <p className="mt-1 font-mono text-xl font-bold text-blue-500 tabular-nums">
                          {currentResult.metrics.r2?.toFixed(3)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">RMSE</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {formatNumber(currentResult.metrics.rmse)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">MAE</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {formatNumber(currentResult.metrics.mae)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Test Rows</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {currentResult.testSamples}
                        </p>
                      </div>
                    </>
                  )}

                  {currentResult.task === 'classification' && (
                    <>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Accuracy</p>
                        <p className="mt-1 font-mono text-xl font-bold text-emerald-500 tabular-nums">
                          {((currentResult.metrics.accuracy ?? 0) * 100).toFixed(1)}%
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Precision</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {((currentResult.metrics.precision ?? 0) * 100).toFixed(1)}%
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Recall</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {((currentResult.metrics.recall ?? 0) * 100).toFixed(1)}%
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">F1 Score</p>
                        <p className="mt-1 font-mono text-xl font-bold text-blue-500 tabular-nums">
                          {((currentResult.metrics.f1 ?? 0) * 100).toFixed(1)}%
                        </p>
                      </div>
                    </>
                  )}

                  {currentResult.task === 'clustering' && (
                    <>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Silhouette Score</p>
                        <p className="mt-1 font-mono text-xl font-bold text-blue-500 tabular-nums">
                          {currentResult.metrics.silhouetteScore?.toFixed(3)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Inertia (WCSS)</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {formatNumber(currentResult.metrics.inertia)}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Clusters</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {currentResult.clusters?.length ?? 0}
                        </p>
                      </div>
                      <div className="rounded-lg bg-[var(--bg-elevated)] p-3.5">
                        <p className="text-[11px] text-[var(--text-secondary)]">Samples</p>
                        <p className="mt-1 font-mono text-xl font-bold text-[var(--text-primary)] tabular-nums">
                          {currentResult.totalSamplesUsed}
                        </p>
                      </div>
                    </>
                  )}
                </div>

                <ul className="mt-3 space-y-1 text-[11px] text-[var(--text-muted)]">
                  {currentResult.notes.map((n, i) => (
                    <li key={i}>• {n}</li>
                  ))}
                </ul>
              </div>

              {/* Actual vs Predicted (Regression) */}
              {currentResult.actualVsPredicted && (
                <div className="dm-card p-6">
                  <h3 className="mb-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                    Actual vs. Predicted Values (Held-Out Test Set)
                  </h3>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                        <XAxis type="number" dataKey="actual" name="Actual" stroke="var(--chart-axis)" fontSize={11} />
                        <YAxis type="number" dataKey="predicted" name="Predicted" stroke="var(--chart-axis)" fontSize={11} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Scatter name="Test Samples" data={currentResult.actualVsPredicted} fill="#3B82F6" />
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Confusion Matrix (Classification) */}
              {currentResult.confusionMatrix && (
                <div className="dm-card p-6">
                  <h3 className="mb-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                    Confusion Matrix (Rows = Actual, Columns = Predicted)
                  </h3>
                  <div className="overflow-x-auto">
                    <table className="w-full border-collapse text-xs">
                      <thead>
                        <tr>
                          <th className="p-2 text-left text-[var(--text-muted)]">Actual \ Pred</th>
                          {currentResult.confusionMatrix.labels.map((lbl) => (
                            <th key={lbl} className="p-2 text-center font-mono text-[var(--text-secondary)]">
                              {lbl}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {currentResult.confusionMatrix.matrix.map((row, rIdx) => (
                          <tr key={rIdx}>
                            <td className="p-2 font-mono font-medium text-[var(--text-primary)]">
                              {currentResult.confusionMatrix!.labels[rIdx]}
                            </td>
                            {row.map((cnt, cIdx) => (
                              <td
                                key={cIdx}
                                className={`border border-[var(--border-subtle)] p-2.5 text-center font-mono font-semibold tabular-nums ${
                                  rIdx === cIdx
                                    ? 'bg-emerald-500/15 text-emerald-500'
                                    : cnt > 0
                                      ? 'bg-red-500/10 text-red-400'
                                      : 'text-[var(--text-muted)]'
                                }`}
                              >
                                {cnt}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              {/* Cluster Scatter Plot (Clustering) */}
              {currentResult.clusterPoints && (
                <div className="dm-card p-6">
                  <h3 className="mb-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                    Cluster Assignments ({currentResult.clusterPoints[0]?.xLabel} vs{' '}
                    {currentResult.clusterPoints[0]?.yLabel})
                  </h3>
                  <div className="h-[260px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ScatterChart margin={{ top: 8, right: 16, left: 8, bottom: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" />
                        <XAxis type="number" dataKey="x" name={currentResult.clusterPoints[0]?.xLabel} stroke="var(--chart-axis)" fontSize={11} />
                        <YAxis type="number" dataKey="y" name={currentResult.clusterPoints[0]?.yLabel} stroke="var(--chart-axis)" fontSize={11} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Scatter name="Clusters" data={currentResult.clusterPoints}>
                          {currentResult.clusterPoints.map((pt, idx) => (
                            <Cell key={idx} fill={CLUSTER_COLORS[(pt.cluster - 1) % CLUSTER_COLORS.length]} />
                          ))}
                        </Scatter>
                      </ScatterChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}

              {/* Feature Weights */}
              {currentResult.featureWeights && currentResult.featureWeights.length > 0 && (
                <div className="dm-card p-6">
                  <h3 className="mb-3 font-display text-sm font-semibold text-[var(--text-primary)]">
                    Standardized Feature Weights
                  </h3>
                  <div className="h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={currentResult.featureWeights} layout="vertical" margin={{ left: 20, right: 20 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--chart-grid)" horizontal={false} />
                        <XAxis type="number" stroke="var(--chart-axis)" fontSize={11} />
                        <YAxis type="category" dataKey="feature" stroke="var(--chart-axis)" fontSize={11} width={110} />
                        <Tooltip contentStyle={tooltipStyle} />
                        <Bar dataKey="weight" name="Standardized Weight" fill="#6366F1" radius={[0, 4, 4, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Model Comparison Table */}
      {datasetResults.length > 0 && (
        <div className="dm-card p-6">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-display text-base font-semibold text-[var(--text-primary)]">
                Model Comparison ({datasetResults.length} run{datasetResults.length > 1 ? 's' : ''})
              </h2>
              <p className="text-xs text-[var(--text-secondary)]">
                Click any trained model row to inspect its charts and confusion matrix.
              </p>
            </div>
            <button
              type="button"
              onClick={onClearModels}
              className="dm-btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs text-red-400 hover:border-red-500/40 cursor-pointer"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Clear Runs</span>
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] text-[var(--text-secondary)]">
                  <th className="py-2 pr-3">Task</th>
                  <th className="py-2 pr-3">Algorithm</th>
                  <th className="py-2 pr-3">Target</th>
                  <th className="py-2 pr-3">Features</th>
                  <th className="py-2 pr-3">Split</th>
                  <th className="py-2">Key Metrics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {datasetResults.map((m) => (
                  <tr
                    key={m.id}
                    onClick={() => setActiveResultId(m.id)}
                    className={`cursor-pointer transition-colors ${
                      currentResult?.id === m.id
                        ? 'bg-blue-500/10'
                        : 'hover:bg-[var(--bg-elevated)]/60'
                    }`}
                  >
                    <td className="py-2.5 pr-3 font-mono uppercase text-blue-500">{m.task}</td>
                    <td className="py-2.5 pr-3 font-medium text-[var(--text-primary)]">{m.algorithmLabel}</td>
                    <td className="py-2.5 pr-3 font-mono">{m.target ?? '(unsupervised)'}</td>
                    <td className="py-2.5 pr-3 max-w-[200px] truncate text-[var(--text-secondary)]">
                      {m.features.join(', ')}
                    </td>
                    <td className="py-2.5 pr-3 font-mono tabular-nums">
                      {m.trainSamples}/{m.testSamples}
                    </td>
                    <td className="py-2.5 font-mono text-[var(--text-primary)] tabular-nums">
                      {m.task === 'regression'
                        ? `R² ${m.metrics.r2} · RMSE ${formatNumber(m.metrics.rmse)} · MAE ${formatNumber(m.metrics.mae)}`
                        : m.task === 'classification'
                          ? `Acc ${((m.metrics.accuracy ?? 0) * 100).toFixed(1)}% · F1 ${((m.metrics.f1 ?? 0) * 100).toFixed(1)}%`
                          : `Silhouette ${m.metrics.silhouetteScore} · Inertia ${formatNumber(m.metrics.inertia)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
