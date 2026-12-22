import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WorkoutTimer } from '../components/WorkoutTimer'
import {
  WorkoutPersistenceController,
  type WorkoutDurabilityStorage,
} from '../controller/workoutPersistenceController'
import {
  initialWorkoutState,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
} from '../model/workoutState'
import {
  RestAlertService,
  REST_ALERT_REPEAT_INTERVAL_MS,
  type RestAlertAudioOutput,
  type RestAlertServiceContract,
} from '../services/restAlertService'
import { WorkoutRuntime, type WorkoutRuntimeController } from './workoutRuntime'

function createController(
  initialState: WorkoutState,
): WorkoutRuntimeController {
  let state = initialState
  return {
    getState: () => state,
    dispatch: vi.fn(async (event: WorkoutEvent) => {
      state = transitionWorkout(state, event)
      return state
    }),
    dispose: vi.fn(async () => undefined),
  }
}

function createAlertService(): RestAlertServiceContract {
  return {
    prime: vi.fn(),
    activate: vi.fn(),
    stop: vi.fn(),
    stopManually: vi.fn(),
    isRepeating: vi.fn(() => true),
    dispose: vi.fn(),
  }
}

function activeState() {
  return transitionWorkout(initialWorkoutState, {
    type: 'workoutStarted',
    atMs: 1_000,
    sessionId: 'session-runtime',
  })
}

function restingState(targetMs = 30_000) {
  return transitionWorkout(activeState(), {
    type: 'setCompleted',
    atMs: 2_000,
    setId: 'set-1',
    restTargetMs: targetMs,
  })
}

async function flushAsyncWork() {
  await act(async () => {
    await Promise.resolve()
    await Promise.resolve()
  })
}

describe('WorkoutRuntime presentation-independent lifecycle', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('keeps active-set state live across Timer detach and reattach', async () => {
    const controller = createController(activeState())
    const runtime = new WorkoutRuntime(controller, { now: () => 5_000 })

    const first = render(<WorkoutTimer runtime={runtime} now={() => 5_000} />)
    expect(
      screen.getByRole('button', { name: 'Set 1 done' }),
    ).toBeInTheDocument()

    first.unmount()
    expect(controller.dispose).not.toHaveBeenCalled()
    expect(runtime.getState().status).toBe('active-set')

    render(<WorkoutTimer runtime={runtime} now={() => 6_000} />)
    expect(
      screen.getByRole('button', { name: 'Set 1 done' }),
    ).toBeInTheDocument()
    expect(runtime.getState().status).toBe('active-set')
  })

  it('keeps rest timing live across Timer detach and reattach', () => {
    let nowMs = 12_000
    const runtime = new WorkoutRuntime(createController(restingState()), {
      now: () => nowMs,
    })

    const first = render(<WorkoutTimer runtime={runtime} now={() => nowMs} />)
    expect(screen.getByRole('heading', { name: '0:20' })).toBeInTheDocument()
    first.unmount()

    nowMs = 17_000
    render(<WorkoutTimer runtime={runtime} now={() => nowMs} />)
    expect(screen.getByRole('heading', { name: '0:15' })).toBeInTheDocument()
    expect(runtime.getState().status).toBe('resting')
  })

  it('crosses the rest target and activates alerts while Timer is detached', async () => {
    let nowMs = 2_000
    const alertService = createAlertService()
    const runtime = new WorkoutRuntime(createController(restingState()), {
      alertService,
      now: () => nowMs,
      repeatRestAlertEnabled: true,
      restSoundEnabled: true,
    })

    const view = render(<WorkoutTimer runtime={runtime} now={() => nowMs} />)
    view.unmount()

    nowMs = 47_000
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000)
    })
    await flushAsyncWork()

    expect(runtime.getState().status).toBe('resting-overtime')
    expect(alertService.activate).toHaveBeenCalledWith('set-1', {
      soundEnabled: true,
      repeatEnabled: true,
    })
    expect(alertService.stop).not.toHaveBeenCalled()

    render(<WorkoutTimer runtime={runtime} now={() => nowMs} />)
    expect(screen.getByRole('heading', { name: 'Set 2' })).toBeInTheDocument()
    expect(screen.getByText('Go. Rest ended 0:15 ago')).toBeInTheDocument()
  })

  it('keeps the real repeat scheduler active when Timer presentation detaches', () => {
    const overtime = transitionWorkout(restingState(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const audio: RestAlertAudioOutput = {
      prime: vi.fn(),
      play: vi.fn(),
      stop: vi.fn(),
      dispose: vi.fn(),
    }
    const cancelRepeat = vi.fn()
    const scheduleRepeat = vi.fn((callback: () => void, intervalMs: number) => {
      void callback
      expect(intervalMs).toBe(REST_ALERT_REPEAT_INTERVAL_MS)
      return 'repeat-handle'
    })
    const alertService = new RestAlertService(audio, {
      schedule: scheduleRepeat,
      cancel: cancelRepeat,
    })
    const runtime = new WorkoutRuntime(createController(overtime), {
      alertService,
      now: () => 37_000,
      repeatRestAlertEnabled: true,
      restSoundEnabled: true,
    })

    const view = render(<WorkoutTimer runtime={runtime} now={() => 37_000} />)
    expect(audio.play).toHaveBeenCalledTimes(1)

    view.unmount()
    expect(cancelRepeat).not.toHaveBeenCalled()
    const repeatCallback = scheduleRepeat.mock.calls[0]?.[0]
    if (!repeatCallback) {
      throw new Error('Expected the repeat callback to be scheduled')
    }
    repeatCallback()
    expect(audio.play).toHaveBeenCalledTimes(2)
  })

  it('keeps semantic alert stop conditions in the runtime', async () => {
    const overtime = transitionWorkout(restingState(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const alertService = createAlertService()
    const runtime = new WorkoutRuntime(createController(overtime), {
      alertService,
      now: () => 37_000,
      repeatRestAlertEnabled: true,
      restSoundEnabled: true,
    })

    await runtime.dispatch({ type: 'workoutPaused', atMs: 37_000 })
    expect(alertService.stop).toHaveBeenCalled()

    await runtime.dispatch({ type: 'workoutResumed', atMs: 38_000 })
    expect(alertService.activate).toHaveBeenCalled()

    runtime.stopRestAlert('set-1')
    expect(alertService.stopManually).toHaveBeenCalledWith('set-1')
    expect(runtime.getState().status).toBe('resting-overtime')

    await runtime.dispatch({
      type: 'setCompleted',
      atMs: 39_000,
      setId: 'set-2',
      restTargetMs: 30_000,
    })
    expect(alertService.stop).toHaveBeenCalled()

    await runtime.dispatch({ type: 'finishRequested', atMs: 40_000 })
    expect(alertService.stop).toHaveBeenCalled()
  })

  it('true runtime disposal cancels targets and disposes alert/controller exactly once', async () => {
    const controller = createController(restingState())
    const alertService = createAlertService()
    const cancel = vi.fn()
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => 2_000,
      targetScheduler: {
        schedule: vi.fn(() => 'target-handle'),
        cancel,
      },
    })

    await runtime.dispose()
    await runtime.dispose()

    expect(cancel).toHaveBeenCalledTimes(1)
    expect(alertService.dispose).toHaveBeenCalledTimes(1)
    expect(controller.dispose).toHaveBeenCalledTimes(1)
  })

  it('does not recreate a rest target or notify subscribers when an in-flight dispatch resolves after disposal', async () => {
    const deferred = (() => {
      let resolve!: (state: WorkoutState) => void
      const promise = new Promise<WorkoutState>((resolvePromise) => {
        resolve = resolvePromise
      })
      return { promise, resolve }
    })()
    const controller: WorkoutRuntimeController = {
      getState: () => activeState(),
      dispatch: vi.fn(() => deferred.promise),
      dispose: vi.fn(async () => undefined),
    }
    const alertService = createAlertService()
    const schedule = vi.fn(() => 'target-handle')
    const cancel = vi.fn()
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => 2_000,
      targetScheduler: { schedule, cancel },
    })
    const listener = vi.fn()
    runtime.subscribe(listener)

    const dispatchPromise = runtime.dispatch({
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-1',
      restTargetMs: 30_000,
    })

    await runtime.dispose()
    deferred.resolve(restingState())
    await dispatchPromise

    expect(schedule).not.toHaveBeenCalled()
    expect(cancel).not.toHaveBeenCalled()
    expect(listener).not.toHaveBeenCalled()
    expect(alertService.activate).not.toHaveBeenCalled()
    expect(alertService.dispose).toHaveBeenCalledTimes(1)
    expect(controller.dispose).toHaveBeenCalledTimes(1)
    expect(runtime.getState().status).toBe('active-set')
  })

  it('does not reactivate alerts when an in-flight dispatch resolves to overtime after disposal', async () => {
    const deferred = (() => {
      let resolve!: (state: WorkoutState) => void
      const promise = new Promise<WorkoutState>((resolvePromise) => {
        resolve = resolvePromise
      })
      return { promise, resolve }
    })()
    const overtime = transitionWorkout(restingState(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const controller: WorkoutRuntimeController = {
      getState: () => activeState(),
      dispatch: vi.fn(() => deferred.promise),
      dispose: vi.fn(async () => undefined),
    }
    const alertService = createAlertService()
    const schedule = vi.fn(() => 'target-handle')
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => 32_000,
      repeatRestAlertEnabled: true,
      restSoundEnabled: true,
      targetScheduler: { schedule, cancel: vi.fn() },
    })
    const listener = vi.fn()
    runtime.subscribe(listener)

    const dispatchPromise = runtime.dispatch({
      type: 'setCompleted',
      atMs: 2_000,
      setId: 'set-1',
      restTargetMs: 30_000,
    })

    await runtime.dispose()
    deferred.resolve(overtime)
    await dispatchPromise

    expect(schedule).not.toHaveBeenCalled()
    expect(alertService.activate).not.toHaveBeenCalled()
    expect(alertService.dispose).toHaveBeenCalledTimes(1)
    expect(listener).not.toHaveBeenCalled()
    expect(controller.dispose).toHaveBeenCalledTimes(1)
    expect(runtime.getState().status).toBe('active-set')
  })

  it('a genuinely new persistence runtime still recovers unfinished durable state as paused', async () => {
    const persisted = restingState()
    if (persisted.status !== 'resting') {
      throw new Error('Expected a resting persisted fixture')
    }
    const storage: WorkoutDurabilityStorage = {
      loadActiveWorkout: vi.fn(async () => persisted),
      saveActiveWorkout: vi.fn(async () => undefined),
      clearActiveWorkout: vi.fn(async () => undefined),
      saveCompletedSessionAndClearActiveWorkout: vi.fn(async () => undefined),
      close: vi.fn(),
    }
    const controller = new WorkoutPersistenceController(storage, {
      now: () => 20_000,
      scheduler: { schedule: vi.fn(() => 'snapshot'), cancel: vi.fn() },
    })
    await controller.initialize()

    const runtime = new WorkoutRuntime(controller, { now: () => 20_000 })

    expect(runtime.getState().status).toBe('paused')
    expect(storage.saveActiveWorkout).toHaveBeenCalledTimes(1)
    await runtime.dispose()
  })

  it('applies sound and repeat changes to the current overtime alert without recreating runtime state', () => {
    const overtime = transitionWorkout(restingState(), {
      type: 'restTargetReached',
      atMs: 32_000,
    })
    const alertService = createAlertService()
    const controller = createController(overtime)
    const runtime = new WorkoutRuntime(controller, {
      alertService,
      now: () => 37_000,
      repeatRestAlertEnabled: false,
      restSoundEnabled: true,
    })

    vi.mocked(alertService.activate).mockClear()
    vi.mocked(alertService.isRepeating).mockReturnValue(false)
    runtime.updateRestAlertSettings({
      soundEnabled: false,
      repeatEnabled: true,
    })

    expect(runtime.getState()).toBe(overtime)
    expect(controller.dispatch).not.toHaveBeenCalled()
    expect(alertService.activate).toHaveBeenCalledWith('set-1', {
      soundEnabled: false,
      repeatEnabled: true,
    })
    expect(runtime.isRestAlertActive()).toBe(false)

    vi.mocked(alertService.isRepeating).mockReturnValue(true)
    runtime.updateRestAlertSettings({
      soundEnabled: true,
      repeatEnabled: true,
    })
    expect(alertService.activate).toHaveBeenLastCalledWith('set-1', {
      soundEnabled: true,
      repeatEnabled: true,
    })
    expect(runtime.isRestAlertActive()).toBe(true)
  })
})
