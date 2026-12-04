"""Create the vector figure from all four-step sequences that end at zero."""
from itertools import accumulate, product
from pathlib import Path
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt

paths = [s for s in product((-1, 1), repeat=4) if sum(s) == 0]
paths.sort(key=lambda s: (max(map(abs, accumulate(s))) == 2, s))
plt.rcParams.update({"pdf.fonttype": 42, "font.family": "DejaVu Sans", "font.size": 9})
fig, axes = plt.subplots(2, 3, figsize=(7.6, 3.05))
fig.subplots_adjust(left=.06, right=.985, bottom=.12, top=.90, wspace=.17, hspace=.61)
for idx, (ax, steps) in enumerate(zip(axes.flat, paths)):
    y = [0, *accumulate(steps)]
    hit = next((h for h, p in enumerate(y) if abs(p) == 2), None)
    end = hit if hit is not None else 4
    color = "#9a492c" if hit is not None else "#145d69"
    ax.axhline(2, lw=.75, color="#a27d70")
    ax.axhline(-2, lw=.75, color="#a27d70")
    ax.axhline(0, lw=.65, color="#bcc4c5")
    if hit is not None:
        ax.plot(range(hit, 5), y[hit:], color="#a4a4a4", ls=":", lw=1.6)
    ax.plot(range(end + 1), y[:end+1], lw=2, color=color, marker="o", ms=3.2)
    ax.scatter(end, y[end], marker="x" if hit is not None else "o", s=32, color=color, zorder=5)
    seq = "".join("R" if s == 1 else "L" for s in steps)
    label = "stopped" if hit is not None else "returns"
    ax.set_title(f"{seq}  ·  {label}", color=color, fontsize=9, loc="left", pad=2)
    ax.set(xlim=(-.15,4.16), ylim=(-2.35,2.35), xticks=range(5), yticks=[-2,0,2])
    ax.spines[:].set_visible(False)
    if idx % 3: ax.set_yticklabels([])
    ax.tick_params(labelsize=7, length=0, pad=1, colors="#43494d")
fig.supxlabel("Step", y=.01, fontsize=9)
fig.savefig(Path(__file__).with_name("six_return_paths.pdf"))
plt.close(fig)
fig, ax = plt.subplots(figsize=(7.5, 1.56))
fig.subplots_adjust(left=.02,right=.98,bottom=.06,top=.99)
for y, indices, label in [(1, range(4), "Front"), (0, range(3,-1,-1),"Back")]:
    ax.plot(range(4), [y]*4, color="#536b6e", lw=1.8, zorder=1)
    for x,n in enumerate(indices):
        ax.scatter(x,y,s=340,facecolor="#f5faf9" if y else "#dfedf0",edgecolor="#145d69",lw=1.25,zorder=3)
        ax.text(x,y,str(n),ha="center",va="center",color="#18444a",fontsize=10,zorder=4)
    ax.text(-.4,y,label,ha="right",va="center",weight="bold",fontsize=10)
for x in (0,3):
    ax.plot([x,x],[0,1],color="#9a492c",lw=2.2,ls="--",zorder=1)
    ax.text(x+.12,.5,"flip",fontsize=9,color="#8c3c20",va="center")
ax.set(xlim=(-1,3.45),ylim=(-.29,1.31))
ax.axis("off")
fig.savefig(Path(__file__).with_name("four_column_states.pdf"))
