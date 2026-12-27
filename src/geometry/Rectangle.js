import { eps } from "../core/Constants.js"
import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
// A rectangle.
export class Rectangle {
    center;
    hAxis;
    vAxis;
    width;
    height;
    material;
    normal;
    /**
     * center   : rectangle center
     * hAxis    : horizontal unit vector in plane
     * vAxis    : vertical unit vector in plane
     * width    : physical width
     * height   : physical height
     */
    constructor(center, hAxis, vAxis, width, height, material) {
        saveGeometryParameters(this, { center, hAxis, vAxis, width, height });
        this.center = center;
        this.material = material;
        this.hAxis = hAxis.normalize();
        this.vAxis = vAxis.normalize();
        this.width = Math.abs(width);
        this.height = Math.abs(height);
        // Verify orthogonality
        const d = Math.abs(this.hAxis.dot(this.vAxis));
        if (d > eps) {
            throw new Error("hAxis and vAxis must be orthogonal");
        }
        this.normal = this.hAxis.cross(this.vAxis).normalize();
    }
    // Test whether a ray intersects the plane of the rectangle,
    // check that it lies within the rectangular area,
    // and return the closest forward hit.
    hit(ray, time = 0) {
        const parameters = getGeometryParametersAtTime(this, time);
        const center = parameters.center;
        const hAxis = parameters.hAxis.normalize();
        const vAxis = parameters.vAxis.normalize();
        const width = Math.abs(parameters.width);
        const height = Math.abs(parameters.height);
        const normal = hAxis.cross(vAxis).normalize();
        const denom = ray.direction.dot(normal);
        if (Math.abs(denom) < 1e-6)
            return null;
        const t = center.sub(ray.origin).dot(normal) / denom;
        if (t < 0)
            return null;
        const p = ray.at(t);
        const rel = p.sub(center);
        const h = rel.dot(hAxis);
        const v = rel.dot(vAxis);
        if (Math.abs(h) > width / 2 ||
            Math.abs(v) > height / 2) {
            return null;
        }
        const facingNormal = denom < 0 ? normal : normal.mul(-1);
        return {
            t,
            p,
            normal: facingNormal.normalize(),
            material: this.material
        };
    }
    // Test whether a ray intersects the plane of the rectangle,
    // check that it lies within the rectangular area,
    // and return the closest forward hit.
    tphvHit(ray, time = 0) {
        const parameters = getGeometryParametersAtTime(this, time);
        const center = parameters.center;
        const hAxis = parameters.hAxis.normalize();
        const vAxis = parameters.vAxis.normalize();
        const width = Math.abs(parameters.width);
        const height = Math.abs(parameters.height);
        const normal = hAxis.cross(vAxis).normalize();
        const denom = ray.direction.dot(normal);
        if (Math.abs(denom) < 1e-6)
            return null;
        const t = center.sub(ray.origin).dot(normal) / denom;
        if (t < 0)
            return null;
        const p = ray.at(t);
        const rel = p.sub(center);
        const h = rel.dot(hAxis) * 2 / width;
        const v = rel.dot(vAxis) * 2 / height;
        if (Math.abs(h) > 1 ||
            Math.abs(v) > 1) {
            return null;
        }
        return {
            t,
            p,
            h,
            v
        };
    }
}
