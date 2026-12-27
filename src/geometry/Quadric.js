import { Vector3 } from "../core/Vector3.js"
import { eps } from "../core/Constants.js"
import { getGeometryParametersAtTime, saveGeometryParameters } from "./GeometryParameters.js"
// A general quadric surface defined by a quadratic equation in three variables. 
// The surface is defined by the coefficients of the equation, a center point, and a material. 
// The equation is of the form:
//    A x^2 + B y^2 + C z^2 + D x y + E x z + F y z + G x + H y + I z + J = 0
// where A, B, C, D, E, F, G, H, I, J are the coefficients that define the shape of the surface. 
// The material defines how the surface interacts with light. 
export class Quadric {
    center;
    A;
    B;
    C;
    D;
    E;
    F;
    G;
    H;
    I;
    J;
    material;
    constructor(center, 
    // quadratic coefficients
    A, B, C, D, E, F, 
    // linear coefficients
    G, H, I, 
    // constant
    J, material) {
        saveGeometryParameters(this, {
            center,
            A, B, C, D, E, F,
            G, H, I, J
        });
        this.center = center;
        this.A = A;
        this.B = B;
        this.C = C;
        this.D = D;
        this.E = E;
        this.F = F;
        this.G = G;
        this.H = H;
        this.I = I;
        this.J = J;
        this.material = material;
    }
    evaluate(p, time = 0) {
        const { center, A, B, C, D, E, F, G, H, I, J } =
            getGeometryParametersAtTime(this, time);
        const x = p.x - center.x;
        const y = p.y - center.y;
        const z = p.z - center.z;
        return (A * x * x +
            B * y * y +
            C * z * z +
            D * x * y +
            E * x * z +
            F * y * z +
            G * x +
            H * y +
            I * z +
            J);
    }
    gradient(p, time = 0) {
        const { center, A, B, C, D, E, F, G, H, I } =
            getGeometryParametersAtTime(this, time);
        const x = p.x - center.x;
        const y = p.y - center.y;
        const z = p.z - center.z;
        return new Vector3(2 * A * x + D * y + E * z + G, 2 * B * y + D * x + F * z + H, 2 * C * z + E * x + F * y + I);
    }
    hit(ray, time = 0) {
        const { center, A, B, C, D, E, F, G, H, I } =
            getGeometryParametersAtTime(this, time);
        const ox = ray.origin.x - center.x;
        const oy = ray.origin.y - center.y;
        const oz = ray.origin.z - center.z;
        const dx = ray.direction.x;
        const dy = ray.direction.y;
        const dz = ray.direction.z;
        const a = A * dx * dx +
            B * dy * dy +
            C * dz * dz +
            D * dx * dy +
            E * dx * dz +
            F * dy * dz;
        const b = 2 * A * ox * dx +
            2 * B * oy * dy +
            2 * C * oz * dz +
            D * (ox * dy + oy * dx) +
            E * (ox * dz + oz * dx) +
            F * (oy * dz + oz * dy) +
            G * dx +
            H * dy +
            I * dz;
        const c = this.evaluate(ray.origin, time);
        const disc = b * b - 4 * a * c;
        if (disc < 0)
            return null;
        const sqrtDisc = Math.sqrt(disc);
        const t1 = (-b - sqrtDisc) / (2 * a);
        const t2 = (-b + sqrtDisc) / (2 * a);
        let t = Number.POSITIVE_INFINITY;
        if (t1 > eps)
            t = t1;
        if (t2 > eps && t2 < t)
            t = t2;
        if (!isFinite(t))
            return null;
        const p = ray.at(t);
        let normal = this.gradient(p, time).normalize();
        if (normal.dot(ray.direction) > 0) {
            normal = normal.mul(-1);
        }
        return {
            t,
            p,
            normal,
            material: this.material
        };
    }
    tphvHit(ray, time = 0) {
        const hit = this.hit(ray, time);
        if (!hit)
            return null;
        const { center } = getGeometryParametersAtTime(this, time);
        const rel = hit.p.sub(center);
        //
        // Example parameterisation:
        // spherical parameters.
        // Works naturally for ellipsoids and spheres.
        //
        const r = rel.length();
        if (r < eps) {
            return null;
        }
        const h = Math.atan2(rel.y, rel.x) / Math.PI;
        const v = 2 * Math.asin(rel.z / r) / Math.PI;
        return {
            t: hit.t,
            p: hit.p,
            h,
            v
        };
    }
}
