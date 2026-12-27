import { eps } from "../core/Constants.js"
import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
// A circular disc defined by a center point, a surface normal, and a radius.
export class Disc {
    center;
    normal;
    radius;
    material;
    // Store the center, normalized normal, radius, and material.
    constructor(center, normal, radius, material) {
        saveGeometryParameters(this, { center, normal, radius });
        this.center = center;
        this.normal = normal;
        this.radius = radius;
        this.material = material;
        this.normal = normal.normalize();
    }
    // Intersect the ray with the plane containing the disc, then reject hits
    // outside the circular boundary.
    hit(ray, time = 0) {
        const { center, normal: rawNormal, radius } = getGeometryParametersAtTime(this, time);
        const normal = rawNormal.normalize();
        const denom = ray.direction.dot(normal);
        if (Math.abs(denom) < eps)
            return null;
        const t = center.sub(ray.origin).dot(normal) / denom;
        if (t < 0)
            return null;
        const p = ray.at(t);
        const offset = p.sub(center);
        if (offset.dot(offset) > radius * radius)
            return null;
        const facingNormal = denom < 0 ? normal : normal.mul(-1);
        return {
            t,
            p,
            normal: facingNormal,
            material: this.material
        };
    }
}
