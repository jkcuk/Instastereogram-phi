import { eps } from "../core/Constants.js"
import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
// A cylinder defined by a center point and an arbitrary axis direction. If
// height is omitted, the cylinder is infinite. If height is provided, the
// cylinder is clipped to that total height and gains flat end caps.
export class Cylinder {
    center;
    axis;
    radius;
    material;
    height;
    // Store the center, normalized axis direction, radius, material, and height.
    constructor(center, axis, radius, material, height) {
        saveGeometryParameters(this, { center, axis, radius, height });
        this.center = center;
        this.axis = axis;
        this.radius = radius;
        this.material = material;
        this.height = height;
        this.axis = axis.normalize();
    }
    // Intersect the ray with the curved side surface and, for finite cylinders,
    // also with the two end caps.
    hit(ray, time = 0) {
        const parameters = getGeometryParametersAtTime(this, time);
        const center = parameters.center;
        const axis = parameters.axis.normalize();
        const radius = parameters.radius;
        const height = parameters.height;
        const hits = [];
        const halfHeight = height !== undefined ? height / 2 : undefined;
        // Side surface: remove the components parallel to the cylinder axis, then
        // solve the quadratic in the remaining perpendicular space.
        const oc = ray.origin.sub(center);
        const directionAxis = ray.direction.dot(axis);
        const originAxis = oc.dot(axis);
        const dPerp = ray.direction.sub(axis.mul(directionAxis));
        const ocPerp = oc.sub(axis.mul(originAxis));
        const a = dPerp.dot(dPerp);
        const b = ocPerp.dot(dPerp);
        const c = ocPerp.dot(ocPerp) - this.radius * this.radius;
        const discriminant = b * b - a * c;
        if (discriminant >= 0 && a !== 0) {
            const sqrtDiscriminant = Math.sqrt(discriminant);
            const ts = [(-b - sqrtDiscriminant) / a, (-b + sqrtDiscriminant) / a];
            for (const t of ts) {
                if (t < 0)
                    continue;
                const p = ray.at(t);
                if (halfHeight !== undefined) {
                    const axialOffset = p.sub(center).dot(axis);
                    if (Math.abs(axialOffset) > halfHeight)
                        continue;
                }
                const axisProjection = axis.mul(p.sub(center).dot(axis));
                const normal = p.sub(center).sub(axisProjection).normalize();
                hits.push({ t, p, normal, material: this.material });
            }
        }
        // End caps only exist for a finite cylinder.
        if (halfHeight !== undefined) {
            const capCenters = [
                center.sub(axis.mul(halfHeight)),
                center.add(axis.mul(halfHeight))
            ];
            for (let i = 0; i < capCenters.length; i++) {
                const capCenter = capCenters[i];
                const capNormal = i === 0 ? axis.mul(-1) : axis;
                const denom = ray.direction.dot(capNormal);
                if (Math.abs(denom) < eps)
                    continue;
                const t = capCenter.sub(ray.origin).dot(capNormal) / denom;
                if (t < 0)
                    continue;
                const p = ray.at(t);
                const radial = p.sub(capCenter).sub(axis.mul(p.sub(capCenter).dot(axis)));
                if (radial.dot(radial) > radius * radius)
                    continue;
                hits.push({ t, p, normal: capNormal, material: this.material });
            }
        }
        if (hits.length === 0)
            return null;
        hits.sort((left, right) => left.t - right.t);
        return hits[0];
    }
}
