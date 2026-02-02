// Generic parameter controls for simulation problems.
// The engine/Python side defines params; this file just renders inputs + validation.

function createNumberInput(param, initialValue, onChange) {
  const wrapper = document.createElement("div");
  wrapper.className = "param-field";

  const label = document.createElement("label");
  label.textContent = param.label || param.name;
  label.htmlFor = `param-${param.name}`;

  const input = document.createElement("input");
  input.type = "number";
  input.id = `param-${param.name}`;
  input.className = "param-input";
  input.value =
    initialValue !== undefined && initialValue !== null
      ? String(initialValue)
      : String(param.default ?? 0);

  if (param.min !== undefined) input.min = String(param.min);
  if (param.max !== undefined) input.max = String(param.max);
  if (param.step !== undefined) input.step = String(param.step);

  const errorEl = document.createElement("div");
  errorEl.className = "param-error";

  wrapper.appendChild(label);
  wrapper.appendChild(input);
  wrapper.appendChild(errorEl);

  const emit = () => {
    const raw = input.value.trim();
    const num = raw === "" ? NaN : parseFloat(raw);

    if (!Number.isFinite(num)) {
      errorEl.textContent = "Please enter a valid number.";
      onChange(param.name, num, { isValid: false, param });
      return;
    }

    if (param.min !== undefined && num < param.min) {
      const minVal = Number(param.min);
      const minStr = Number.isFinite(minVal)
        ? minVal.toFixed(3)
        : String(param.min);

      errorEl.textContent = `Minimum is ${minStr}.`;
      onChange(param.name, num, { isValid: false, param });
      return;
    }

    if (param.max !== undefined && num > param.max) {
      const maxVal = Number(param.max);
      const maxStr = Number.isFinite(maxVal)
        ? maxVal.toFixed(3)
        : String(param.max);

      errorEl.textContent = `Maximum is ${maxStr}.`;
      onChange(param.name, num, { isValid: false, param });
      return;
    }

    errorEl.textContent = "";
    onChange(param.name, num, { isValid: true, param });
  };

  const handleKeyup = (evt) => {
    if (evt.key === "Enter") emit();
  };

  input.addEventListener("change", emit);
  input.addEventListener("blur", emit);
  input.addEventListener("keyup", handleKeyup);

  return {
    element: wrapper,
    input,
    get value() {
      const raw = input.value.trim();
      return raw === "" ? null : parseFloat(raw);
    },
    set value(v) {
      input.value = v === null || v === undefined ? "" : String(v);
    },
    destroy() {
      input.removeEventListener("change", emit);
      input.removeEventListener("blur", emit);
      input.removeEventListener("keyup", handleKeyup);
    },
  };
}

function createSelectInput(param, initialValue, onChange) {
  const wrapper = document.createElement("div");
  wrapper.className = "param-field";

  const label = document.createElement("label");
  label.textContent = param.label || param.name;
  label.htmlFor = `param-${param.name}`;

  const select = document.createElement("select");
  select.id = `param-${param.name}`;
  select.className = "param-input";

  const options = param.options || [];
  options.forEach((opt) => {
    const option = document.createElement("option");
    if (typeof opt === "string") {
      option.value = opt;
      option.textContent = opt;
    } else {
      option.value = opt.value;
      option.textContent = opt.label ?? opt.value;
    }
    select.appendChild(option);
  });

  const errorEl = document.createElement("div");
  errorEl.className = "param-error";

  wrapper.appendChild(label);
  wrapper.appendChild(select);
  wrapper.appendChild(errorEl);

  if (initialValue !== undefined && initialValue !== null) {
    select.value = String(initialValue);
  } else if (param.default !== undefined && param.default !== null) {
    select.value = String(param.default);
  }

  const emit = () => {
    const val = select.value;
    errorEl.textContent = "";
    onChange(param.name, val, { isValid: true, param });
  };

  select.addEventListener("change", emit);

  return {
    element: wrapper,
    input: select,
    get value() {
      return select.value;
    },
    set value(v) {
      select.value = v === null || v === undefined ? "" : String(v);
    },
    destroy() {
      select.removeEventListener("change", emit);
    },
  };
}

function createBooleanInput(param, initialValue, onChange) {
  const wrapper = document.createElement("div");
  wrapper.className = "param-field param-field--checkbox";

  const label = document.createElement("label");

  const checkbox = document.createElement("input");
  checkbox.type = "checkbox";
  checkbox.id = `param-${param.name}`;
  checkbox.className = "param-checkbox";

  const labelText = document.createElement("span");
  labelText.textContent = param.label || param.name;

  label.appendChild(checkbox);
  label.appendChild(labelText);
  wrapper.appendChild(label);

  const errorEl = document.createElement("div");
  errorEl.className = "param-error";
  wrapper.appendChild(errorEl);

  if (initialValue !== undefined && initialValue !== null) {
    checkbox.checked = !!initialValue;
  } else if (param.default !== undefined && param.default !== null) {
    checkbox.checked = !!param.default;
  }

  const emit = () => {
    const val = !!checkbox.checked;
    errorEl.textContent = "";
    onChange(param.name, val, { isValid: true, param });
  };

  checkbox.addEventListener("change", emit);

  return {
    element: wrapper,
    input: checkbox,
    get value() {
      return !!checkbox.checked;
    },
    set value(v) {
      checkbox.checked = !!v;
    },
    destroy() {
      checkbox.removeEventListener("change", emit);
    },
  };
}

// Build controls for a param list inside `container` and wire them to a callback.
export function buildParamControls(
  container,
  paramDefs,
  initialValues,
  onParamChange
) {
  container.innerHTML = "";

  const controls = {};
  const values = {};

  (paramDefs || []).forEach((param) => {
    const initialValue = initialValues[param.name] ?? param.default;
    const inputType = param.inputType || "number";

    let control;
    if (inputType === "select") {
      control = createSelectInput(param, initialValue, onParamChange);
    } else if (inputType === "checkbox" || inputType === "boolean") {
      control = createBooleanInput(param, initialValue, onParamChange);
    } else {
      control = createNumberInput(param, initialValue, onParamChange);
    }

    controls[param.name] = control;
    values[param.name] = control.value;
    container.appendChild(control.element);
  });

  return {
    controls,
    values,
    destroy() {
      Object.values(controls).forEach((c) => c.destroy());
      container.innerHTML = "";
    },
    getControl(name) {
      return controls[name] || null;
    },
  };
}
