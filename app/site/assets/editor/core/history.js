(function (global) {
  "use strict";

  const NS = global.UNKEditor = global.UNKEditor || {};
  const U = NS.util;

  const LIMIT = 60;
  const states = new Map();

  function stateOf(project) {
    let state = states.get(project.id);
    if (!state) {
      state = { undo: [], redo: [], key: null, at: 0 };
      states.set(project.id, state);
    }
    return state;
  }

  function snapshotOf(project) {
    return U.clone({
      title: project.title,
      template: project.template,
      originLang: project.originLang,
      nodes: project.nodes
    });
  }

  function restore(project, snapshot) {
    project.title = snapshot.title;
    project.template = snapshot.template;
    project.originLang = snapshot.originLang;
    project.nodes = U.clone(snapshot.nodes);
  }

  function record(project, key) {
    const state = stateOf(project);
    const now = Date.now();
    if (key && state.key === key && now - state.at < 900) {
      state.at = now;
      state.redo.length = 0;
      return;
    }
    state.undo.push(snapshotOf(project));
    if (state.undo.length > LIMIT) state.undo.shift();
    state.redo.length = 0;
    state.key = key || null;
    state.at = now;
  }

  function apply(project, direction) {
    const state = stateOf(project);
    const from = direction === "undo" ? state.undo : state.redo;
    if (!from.length) return false;
    const to = direction === "undo" ? state.redo : state.undo;
    state.key = null;
    state.at = 0;
    to.push(snapshotOf(project));
    restore(project, from.pop());
    return true;
  }

  function canUndo(project) {
    return !!project && stateOf(project).undo.length > 0;
  }

  function canRedo(project) {
    return !!project && stateOf(project).redo.length > 0;
  }

  function count(project) {
    const state = stateOf(project);
    return { undo: state.undo.length, redo: state.redo.length };
  }

  function forget(projectId) {
    states.delete(projectId);
  }

  NS.history = {
    LIMIT,
    record,
    apply,
    canUndo,
    canRedo,
    count,
    forget,
    snapshotOf,
    restore
  };
})(typeof window !== "undefined" ? window : globalThis);
