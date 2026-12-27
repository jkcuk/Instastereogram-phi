import { eps } from "../core/Constants.js"
import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
export class Parallelogram {
    center;
    hAxis;
    vAxis;
    material;
    normal;
    /**
     * center   : centre of parallelogram
     * hAxis    : spans one direction (half-extent)
     * vAxis    : spans another direction (half-extent)
     */
    constructor(center, hAxis, vAxis, material) {
        saveGeometryParameters(this, { center, hAxis, vAxis });
        this.center = center;
        this.hAxis = hAxis;
        this.vAxis = vAxis;
        this.material = material;
        if (hAxis.cross(vAxis).length() < eps) {
            throw new Error("hAxis and vAxis must not be collinear");
        }
        this.normal = hAxis.cross(vAxis).normalize();
    }
    // --------------------------------------------------
    // Ray intersection
    // --------------------------------------------------
    hit(ray, time = 0) {
        const { center, hAxis, vAxis } = getGeometryParametersAtTime(this, time);
        const normal = hAxis.cross(vAxis).normalize();
        const denom = ray.direction.dot(normal);
        if (Math.abs(denom) < eps)
            return null;
        const t = center.sub(ray.origin).dot(normal) / denom;
        if (t < 0)
            return null;
        const p = ray.at(t);
        const rel = p.sub(center);
        // Solve rel = u*hAxis + v*vAxis
        const det = hAxis.cross(vAxis).dot(normal);
        const u = rel.cross(vAxis).dot(normal) / det;
        const v = hAxis.cross(rel).dot(normal) / det;
        // inside check
        if (Math.abs(u) > 0.5 || Math.abs(v) > 0.5) {
            return null;
        }
        const facingNormal = denom < 0 ? normal : normal.mul(-1);
        return {
            t,
            p,
            normal: facingNormal,
            material: this.material
        };
    }
    // --------------------------------------------------
    // Parametric hit (for texture-style coords)
    // --------------------------------------------------
    tphvHit(ray, time = 0) {
        const { center, hAxis, vAxis } = getGeometryParametersAtTime(this, time);
        const normal = hAxis.cross(vAxis).normalize();
        const denom = ray.direction.dot(normal);
        if (Math.abs(denom) < 1e-6)
            return null;
        const t = center.sub(ray.origin).dot(normal) / denom;
        if (t < 0)
            return null;
        const p = ray.at(t);
        const rel = p.sub(center);
        const det = hAxis.cross(vAxis).dot(normal);
        const u = rel.cross(vAxis).dot(normal) / det;
        const v = hAxis.cross(rel).dot(normal) / det;
        if (Math.abs(u) > 0.5 || Math.abs(v) > 0.5) {
            return null;
        }
        return {
            t,
            p,
            h: 2 * u,
            v: 2 * v
        };
    }
}
