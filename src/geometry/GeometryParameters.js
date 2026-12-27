function isVector(value) {
    return value !== null &&
        typeof value === "object" &&
        typeof value.x === "number" &&
        typeof value.y === "number" &&
        typeof value.z === "number";
}

function copyVector(value, x, y, z) {
    return Object.assign(
        Object.create(Object.getPrototypeOf(value)),
        value,
        { x, y, z }
    );
}

function copyInitialValue(value) {
    return isVector(value)
        ? copyVector(value, value.x, value.y, value.z)
        : value;
}

function zeroDerivative(value) {
    if (typeof value === "number") {
        return 0;
    }
    if (isVector(value)) {
        return copyVector(value, 0, 0, 0);
    }
    // Text-like and absent parameters have no numeric time derivative.
    return null;
}

export function getParameterDerivatives(target) {
    let derivatives = target.parameterDerivatives;
    if (!derivatives && target.derivatives) {
        derivatives = { ...target.derivatives };
        const positionParameter =
            target.kind === "cuboid"
                ? null
                : {
                    cone: "apex",
                    plane: "point"
                }[target.kind] ?? "center";
        const legacyNames = {
            position: positionParameter,
            length: target.kind === "cylinder" ? "height" : null,
            coneHeight: target.kind === "cone" ? "height" : null,
            rectWidth: target.kind === "text" ? "width" : null,
            rectHeight: target.kind === "text" ? "height" : null
        };
        for (const [oldName, newName] of Object.entries(legacyNames)) {
            if (newName && derivatives[oldName] !== undefined) {
                derivatives[newName] ??= derivatives[oldName];
                delete derivatives[oldName];
            }
        }
    }
    if (derivatives) {
        target.parameterDerivatives = derivatives;
        target.derivatives = derivatives;
    }
    return derivatives;
}

export function getGeometryParametersAtTime(target, time = 0) {
    return Object.fromEntries(
        Object.entries(target.initialParameters).map(([name, initialValue]) => {
            const derivative = target.parameterDerivatives[name];
            if (typeof initialValue === "number" && typeof derivative === "number") {
                return [name, initialValue + derivative * time];
            }
            if (isVector(initialValue) && isVector(derivative)) {
                return [
                    name,
                    copyVector(
                        initialValue,
                        initialValue.x + derivative.x * time,
                        initialValue.y + derivative.y * time,
                        initialValue.z + derivative.z * time
                    )
                ];
            }
            return [name, copyInitialValue(initialValue)];
        })
    );
}

export function saveGeometryParameters(target, parameters) {
    target.initialParameters = Object.fromEntries(
        Object.entries(parameters).map(
            ([name, value]) => [name, copyInitialValue(value)]
        )
    );
    target.parameterDerivatives = Object.fromEntries(
        Object.entries(parameters).map(
            ([name, value]) => [name, zeroDerivative(value)]
        )
    );
    target.derivatives = target.parameterDerivatives;
}
