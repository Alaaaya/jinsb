// IslandPets 1.0 - original animated characters that live around the Dynamic Island: they hang and swing from its
// bottom edge, walk along it, jump, sit, sleep with Zz, peek out from under it and chase each other. With
// "Roam whole screen" on they can also drop down to the home screen icons, hop between them and walk the dock.
//
// Performance: every movement and sprite cycle is a Core Animation animation (CAKeyframeAnimation on "position" /
// "transform.rotation.z" / "opacity", UIImageView animationImages for frames). JavaScript only runs on a slow,
// randomised state timer (every 4-10 s) that picks the next behaviour and installs the animations, plus rare
// event hooks (app open/close, lock/unlock, screen off/on). No per-frame JS, no shadows, no masks.
// The overlay is a passthrough UIWindow (userInteractionEnabled = NO), so touches always reach what is below.

const IP_TAG = 774411;
const SPRITES = {"cat":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACvUlEQVR42u2cK08DQRRGtwRbBwL6+AFU4RosFlNBUA2KP4AkqWqChKCrCIogMFgsqUNB0C1QAa4JFhTtFXuzM9157LbnqKaZ7k47fId7p9tNEgCAaFRCnmynsf37//h1/Fkp6ocScp5r/A3GhQWIzHrIOA/7u7Pn272kUDqKNU8SgIJQUBSKoCNNOyQABcHSKyj5PhQ6SlJ1JNHUZNI0yTGaBuV8ko07EoCCYMkVZKAjiaYmrZpSVaOclwSgIIiBl6ZHbXDyRF5UJpPRe+qQrWbdvWrEedu958yqjASgIChHFaQ0O1IvqlIsmfxc2h0zYHVEAlAQCgpG++osuzkqACHnSQJQEI2YV4rwrVMuHXlovkgACgIWgAUAFmDVGjETqscPs8fT64PSHZ8EoCCIrqA8zVetVps9fjt337jZHt/3JZQkAAWhICeq0ZB7KXn2gqr7pwu/dvp4sfBr5fxN3rutmkgAClptrP+Ty+i9jD4yx7eatYUVZKKd6e14Pv6o4VxHUkG279dERyQABaEgJ9WOxCSq2j6MiXZae935uZ5uMp+31ZHcLzJRDVUQCgLnCpLauT/ZTB3TGXylRs9EWSYVUZ7mK08VpDVfeVRDAlAQpOFlO9oknnJrV9OR1IXvvSDf1/+QABQEwRRkqylbHbkilnZIAAoCJ41YyKbMNyGbLxKAgiBTQbY6kgryrRejb8pKUjWRABREI+YEqSZNR761o433oSMSgIKgUArSdBRSO2XUEQlgAVBQJrLp6AwSqz0iIAEsADisgjQdaQz7dT5lEsACgI9GzPZ28baEvC6IBKAgiEHQW5bplZKH3445ugraRLkkAAVBlCooVqXko6rh0kQUBEupIFfYVixluUksCWABUFDp8L0HRQJQEKyUgoy2mntdEgAswNJRKcIkTKoX270aH8ckASgIXPMHUlgs2VHi4jkAAAAASUVORK5CYII=","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACv0lEQVR42u2dK08DQRRGtwRbBwJa+AGgcA0Wi6kgKILiDyBJqkiQEHQVQREEBosldSgIurwEuCZYUJQr9mZnOs9tz1FNs91Hh+9w73S2LQoAgGQ0Yh5sbWX55+/x08t7I9c3JeZ5zvE3mBYGIDHzMeM8ON4YP9/pFVnpKNV5kgAUhIKSkIOONO2QABQEU6+g4mtH6Kgo1ZFEU5NJ0yS30TQoz6dYuCYBKAimXEEGOpJoatKqKVU1ynFJAAqCFARpetQGxyXyojL5GL6WbrK02vavGnHcTu+hsiojASgI6lEFKc2O1IuqFEs+vs/s9hmxOiIBKAgFRaNzflTdHGVAzPMkASiIRiwoOXzq5KSjAM0XCUBBwAAwAMAAzFojZkJz/3b8eHSxXbv9kwAUBMkV5NJ8tVqt8ePnE/+Nm+3+Qy+hJAEoCAV5UY2GnEtxmQtqbh1O/NrR3enEr5Xnb3LttmoiAShotrH+Ty6j9zh8q9x+fbU1sYJMtDO6evnffnfFu46kgmyv10RHJAAFoSAv1Y7EJKraPIyJdtY39/6PdX9Z+bytjuR8kYlqqIJQEHhXkNTOzcFi6Tbd/mdp9EyUZVIRuTRfLlWQ1ny5qIYEoCAoI8h0tEk85dSupiOpi9BzQaHX/5AAFATRFGSrKVsd+SL0VDMJQEEQtBEzacpM9l+XVdPcpoqCIFoVJCPW7RdWOjKpKEJ/QB+iaiIBKAiybcSkmqSyfFU4tnNBcvucdUQCGAAU5B3bSsmXduqoIxLAAKCgSnw1ZUACGABwrII0HWkMjtu8yySAAQCFuF/cmqgpc7kpQ9MvCUBBkKQKSoXtMkVfcz78lCEKgtpVQS4VkVaBuFRTtnfrx1wpTQJQEFVQtmgrqEkAMAAoKKGOXCoxEgAMwEwpyLaSyeH35UkAAwCxaMzaBZtURNwpj4IgFr96vDPHXEDNIwAAAABJRU5ErkJggg==","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACwUlEQVR42u2cK08DQRRGtwSLAwEL/QFU4RosFoMgKILiDyBJUCRICBpFUASBwWIJDgVB8xTgmmBBUa7ozdzZnZ2ZpeeoTbOvdvqd3Ds7bVEAACSjE/Niiwtz37/bD89vnVw/lJj3OcF3MC0MQGImY8b5dn9p+Hp/r8hKR6nukwSgIBSUhBx0pGmHBKAg+PcKKj7XhY6KkTqSaGqyNE1yH02D8n6K6QsSgILgnyvIoCOJpiatmlJVo1yXBKAgSEEjTY/a4NSJvKhM3p9eRu4y250Prxpx3f7enbMqIwEoCNpRBSnNjtSLqhRP3r+O/M4ZsToiASgIBUWjf7zrbo4yIOZ9kgAURCPWKDk8daqlowaaLxKAgoABYACAARi3RszC1NbVcHtwutq685MAFATJFVSn+SrLcrj9eBC+cfM9f9NLKEkACkJBQVSjIedS6swFTa3sVD52cH1Y+Vh5/5b37qsmEoCCxhtTXLS43T+9Oo/tdcvKCrJoZ3D+/Lf/xkJwHUkF+b5fi45IAApCQU7tXG7PjNxn7eSjqKombR7Gop3e8ubftW7OnK/76kjOF1lUQxWEgiBJI6ZFr9ctnQ2aVhFJLWg60vRSRzsWvdRRDQlAQdCognzjKad26+jIgkU7Ta//IQEoCII3YlpTJiNsmbK2VEdNkEo7JAAFgVNBvjrS5oXasiKaKggFQasbMakmTUehMD0p83zyZfnTD36ggYIg2ypII9Sv3VOtC2q6UiIBKIgqyImM29pJUVlHMbWjnSeUjkgACoIkjZimI73BmedTJgEMAIRSkKYjrXEDEsAAgE7U/wvSKyX3UzPmggAFoaAImgqlI9/liJbroiAUBFk1YqkI9ct3qRHtQbyl8SQBKAjGSkHaH2jUWQbJ6mgUBAwAAwAMAFVQu8ihmSIBKAiq0snthixP0HLTCAlgAKAqP5qGOVauTe8sAAAAAElFTkSuQmCC","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACbUlEQVR42u2dIU8DMRiG7wh2DgQM+AGgcAsWi0EgFxR/AEkyRYIkmUYRJAKDxRLcFAQNBAS4/YChOLrkmn3dtf3a3fMkJCdKb+HL++Rru5SyiMj25vrk7/n58cbpd3f2+tXzy/tnqTF/CJYKUIUCUAAKABSgvZRaLzY7lqfz3doxvcFo7s7EdX4TuiAUBLFYTk07WpifpzcoJrF0RAJQEApqLSlokARQABSkz8/R//PK7eK/lwSgIEi2CzK1UIxqF3H+5icBKIg/gS7Bt12t+z8SFYToTBzf22RLnASgIMivCwqxUEqs8yEBFADUFdQbnhW13VEIBPoyu52Y29QkAAWxEItGyofyNh1xKI+CIGsF5aIdLR2RABTEQixZOsf31fP4+kB9HhKAgqBVBeh2u9VPCvOQABIAFIACAAVgIRaH1wvB3pHg4F40DwlAQaBAlidiX28fM8esbW3MPT8nYigIFlJBIXTkC18Xg5hI5iEBKAgFqaOlI1/auTtZrR1zePU9c34SgILaTRJ7QWY8zbt6TJqoKYWryUgACoJkFWTDV0c0fR3ZyEu3Zut8SAAKguwU1GQh1tk/rZ7HD5eOOop3OyIJQEGQXRdkU43rGImaJPcRSTofyf4PCUBBoK6gFE7EzPdKDvpJAAoC3yR9IibpfFwxOyJf2nHtfEgACoIsFmKmLproSLIQk+jFRpN9JBKAglBQFrjqSKKd0HohASgIFkZBEh016XY4EUNBgIKETH23Z9CvHZPL9WgkgAKgoKwxuxdv/+iHBKAgaKuCRNvOls4nxDwkAAVBSMrUPpCkk5Hs2/iahwSgIAjJL3KH7D+p5ZaIAAAAAElFTkSuQmCC","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACyUlEQVR42u2doU/DQBSHbwSLAwFj+wOYwhEks5gJgiIo/gEkCYoECUGjCIogMFiQBIeCoNkAAW4JFhTjLfSl99per12+TzVN1zW5/D7euzu6hgvMUmvh+/f4/mB5dH5l/2F0/NR/a7jIxHrOKQdRYQAiMx3ri8dj7r5j6EjTDglAQTDxCnKfG0JHLlFHEk1NUiM+12galM/jZi9JAAqCCVeQh44kmpq0akpVjfK9JAAFQQyCND1qg5Mn8qIyeX8ZJF4y314sXjXie0PMC5EAFEQVFAel2ZF6UZVi5P3r2HbPEqsjEoCCUFBprJzspTdHFaDM5yQBKIhGLChVWHXKpSMW5VEQMAAMADAANGKlMLN9PToenq3X7v4kAAVBFAV57b3xoNlsjo6fD4tv3Kz3D72FkgSgIBRUiHYe785Trx/eHGWvXrq7mT9b1Pc+dv/Od1a3TFsoSQAKgiTMf8nHtPPymv6BwW1mFfhoZ3jR/7t+s1W4jsaeYXEt9fpOu2nSEQlAQSgoc5Ol4aMmbR7GRzud1S2XVH1p5606kvNFPqqhCkJBULiCpHauduYSr+mdfiSe1+Z/5AK3zxxRnuYrRFPG7mgUBEUTbUXMR0dSF6Hngqx6JAEoCGqtIFlFyJUmHx2F0CAJQEFQOwXJBk1rynwavVi7prVXk5EAFATRFSSrlN6pS50XyhN/K14rZcaqiVeWoSCodSMm1RSiorDOBcnrrTrSnp//EUNBUFkFaToqUzshdBT6RbIkAAWhIFMMQzRlJAAYABSUoSqQOgpdEZEAYAAmkVLfF6QRepuidV9Qmb/iQQJQEAqKQp5F+aJWxKrwW2YkAAXRiNWOENsUSQAKAhTkWbH4UJeXxJIABgAF1Q7rTxaSAGAAGABgABgA+EejCg/hU71Yp4tD3JMEoCCYGAVZX/oqX0dWBXWQAAYAqIJIADAANecHNVchXBSyTNQAAAAASUVORK5CYII=","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABpklEQVR42u3bIU7DUBjA8Y5gkQgIoAlubp4T7BBcAEkyRYLkAjsEJ8CDmiN4AgbJAYaCVOzL+tbXlkd/P7UsTZNu+/55b2mrCgAAAAAAAAAAAAAAAAAAkk3GfPEXp8frn9cvbx+TIc655zc4LF/AwPbHnJ2n2+nv+7NFtXOO2pzTBEiQBJExZSZAgugtQfUxrMu1qelTtHrp+rpMgARJ0M7Zebg63HjMfFmtuxzbPlcsUZqanKfJpswESJAEZcnOX8hLrtxFeWmSndlilXS8CZAgCcpivvxM2rBEm7guNlDDbehWWz8TEyBB4zbJtfKJEhSlps1fuCWKcmQCJMgqqNPN0dhSYwJ8AWRZBbVZER2dnRRx8ec3q63HvN5Ndz7eKkiCGGQVVIooFweX1xvff3/efs6vx3sTIEHkXQWNYUUUZaeNeo6sgiSILAlKzVEpCcqVoybZMQESRJYERTn6r39B19MUbbiaZMcESBDZEzSGHNXzEkm9PdIESJAEdarE+4Ki1HhGTIIoLkGpaUoV3Y3cRp/PtZkACZKgonXxjJgJkCAARuAb4+iuLMzcRIwAAAAASUVORK5CYII="},"dog":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACQklEQVR42u2dvUoDQRRGV/EFxM5FsE6lFlqJ2IuFT6D2ARs7SzvL9JonUBB7kVTaaJVaEAQL8RFit94i4967M7M7w54DQgjJZJfrd7izsz9FAQAAAAAAAAAAAAAQnYVcNnSwtjpr+t3px2ey+7nI/yAF6DVLuajmZrjZeMyTUTFLVU0kgALQBbXWpbgiL7/roxq7ml5N2xajyyIBKAgFBdHO8e5y7efHk58idIcTQ0cS635ZdUQCUBATsU5IQTuu7XHpiASgIOi8C7J2Pi72Ntbnvr99/lC9frk6CL7DmvGf3t4bj2/tiEgACqIASVGWZfWX4/gkgAQABaAAQAEyIblF+buz+ceIBkfD6vXO/mntOM+P138TottR7fgkAAUBCvpHO6HGkToiAUABUFAD7cgOJ3cdkQAKgII6QS58ywVxqQWNjuSkTKMml3bk9vis9JEAFAQWVIvyoRbiXQvWmrOjpY6+L+5rf2vl8tCkHdf2cGoiCoJeTcRU3ctW/ee/EjvmQwIoADTugkJ1RDleoKHSI9eIoSBoS0FWHbnOgvb6XcUxohiHmjWXtZIAFAStTcRkDMeTIsjxIh/tuD4/TXhSRgIoAAoKgktHPl0Q5wUBBaAAQAEoAFAACgAUgIlYy1hPU9SMQwKAAqRE9Hsna258al2UD7UiZl2Ij3GvaRKAguiC4nYyHvdkbrOr6epW9iQABaGgLLB2LKndGJYEUADIWkGxOysSgIKAAlAAoAA9I4mnjMZ4Vlfs53+RABQEIfgFOI3Le5QgxokAAAAASUVORK5CYII=","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACS0lEQVR42u2dsUoDQRBAN+IPiJ2HYJ1KLbQSsRcLv0DtAzZ2lnaW6WO+QEHsRVJpEytrQRAsxE+IlXGEbG7ndvdu13sPhBCSvT3Geczc7l2MAQAAAAAAAAAAAACITieXiXZXVyZVv/vy9p7seS7wP0gAWs1iLqq56m1UHvO4byapqokMIABUQbVVKbaUl9/1UY1eTWPV3GJUWWQACkJBQbRztLNU+vnh6MuErnBi6EiiPS+tjsgAFEQj1ggpaMc2H5uOyAAUBI1XQdrKx8bu+trM97fO7qavny73g5+wy/gPz6+Vx9dWRGQACiIASVEUxfQvx/HJADIACAABAAKQCcktyt+czr5G1D3sTV9v752UjvN4P/htiK77peOTASgIUNAc7YQaR+qIDAACkIWCQl2CDqUdWeHkriMygACgoEaQC99yQVxqwUVHsilzUZNNO3I+sTVLBqAg+KHWRXnbgrXL7mipo8/z29JjLV8cqLRjmw9bE1EQJFUFyRQbjkxtDdofjWyWf/5D2WT53AZLBqAgyK4Ra+q+MIn2uLZd09wjhoKgtkYsVINm2x3tdCyHa0QxLjW73NZKBqAgaERBsSscnwX6UDpCQSgI/k0jFls7tnHYFwQEgAAAASAAQAAIABAAGrE5aLcpuozjQoyVLzIABUF2CvLRUahrPrGfL00GoKB2E/3x7drVMVsF4vf4+rGpOgcUhIKgvY2YSH/br2CQAUAAUFDNOvKpxMgAIACtUpC2kkn5ZwfJAAIAoem07YRj/y4YGYCCQMM3VDvY1/pxrdYAAAAASUVORK5CYII=","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACSklEQVR42u2dvUoDQRCAT8kLiJ2HYJ1KLbQSsRcLn0DtAzZ2lnaW6TVPkIDYi6TSRitrQRAsxEeI3WUCGW9/73bj94EQQrLZMM7H3M7upSgAAAAAAAAAAAAAAKKzlMtEu+trE9f3vn18Jvs9l/kfJAD/mk4uqrntbTmPedovJqmqiQwgAFRBjVUpWsrL9/qoxl5NL1Zzi1FlkQEoCAUF0c7J3krt6wfjnyJ0hRNDRxLb72WrIzIABXEh1gopaEebj6YjMgAFQetVkG3lo7G/uTH3+Z2L++rx8/Vh8C9sMv7j67vz+LYVERmAgghAUpRlWf3lOD4ZQAYAASAAQAAyIbmm/Oh8/hpR97hXPd49OKsd5+nhZnpBNOzXjk8GoCBAQX9oJ9Q4UkdkABAAFOSgHVnh5K4jMoAAoKBWkI1v2RCXWjDRkbwoM1GTph05H59OHxmAgsAGo6Z8qEa81rA22R0tdfR9eVf7WatXR1ba0ebD1kQUBAtZBdkeO53RyHb9678SW/MhAwgAOFdBPhWRtgUxNUwqIlWPnBFDQdCUgmx1FENBJmtEPkvN2gGNGCfryQAUhIKCX1hJHYVSkE+DPlTny+RkPRmAgsCGYGtBMiUH4+n9eXwUxL4gIAAEAAgAAQACQACAACwi0W9catJRMrl3EGtBgIJQUAOaCqUjE+1oO7RREAqCpujkOOlQDXepEe0W9zOfS1MeBQEK0vft+NwMtq1f0yADUBABAAJAAIAqyL96aetiigxAQeBKcr8yGvtMFhkABCAlfgGcCNpOTPTtKQAAAABJRU5ErkJggg==","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACRElEQVR42u2dsUrDQBjHE/EFXA2CcydddBJxd/IJrHvBxadwzG77BHbpLtJJF506C4Krj6CT6afkw1y+XO6u+f1ACNJeD/58P+5yd0me9chob/fr5/rp4c7pu8dnV9X16v0jD9G+D7YyCAoBEAABAAEMlzzUD8sRy3RyWPuZcfnSemTiu30qAAUBARAAEAABAAEQABAAAQABJMh2Kh2V93aoACAAFNQz2i1lKgAIIGW8rAI1GbHIFagmq1c+0FbEXPtPBaAgCK4gWbaXJzv/fn62/IxqhCN15Np/i46oABTERIyJ1Z/+PL6+UQEoCOIfBbmOfDROD/Zr/390s6iun2/PW7ffpB2LdiwjIioABRFAtBRFUf3F0A4VQAUAARAAEMAGEfWi/Px6fX9mdDGpruWpdg15Un6elVQAEAAKckVqp6t2VvclFQAEgIIs2nF9FlDMOqICCAAFRYXUQlejIK19KgAIIDRRbE2UaPuFLDrStCO3I0rYmoiCYFCjIFnC4zKrPRwxNdxS1lTjeihD09Rsue4z+4JQEAQZBWkjoiba0b7rYwd1kyclWkZ0KAgFQXAFWZTlqh3L7WUmYkAATMRaqMb1M03U1Kd2qAAUBMEVFOoBHTFohwpAQZDERMz3orx2NNW3dqgAFARJTMS62iOkTcS0jQG8yhAFAQoy6sj11jTvEUNBgIKMOopt5zMVQACwkQr6tZhe1p+aT+Vx91QAAaCgpLHscKYCgAAIgACAAAZMHluHunqBTp8v4qECUBC05Ruvxe2XLokTpQAAAABJRU5ErkJggg==","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACU0lEQVR42u2dsUoEMRBAo/gDYuciWF+lFlqJ2IuFX6D2BzZ2lnaW16tfoCD2IlbaaGUtCIKF+Alnt05xcWd2k2xyvgfCcezlsozzmEl2b50DAAAAAACApMyUMtHB0uK47Wdf3z+yPc9Z/gcJwL9mrhTVXAxXW495MHLjXNVEBhAAqqBkVYov5eVnu6jGrqZn09xiVFlkAApCQUG0s78533j85cO3C13hxNCRxHpeVh2RASiIRqwXctCObz4+HZEBKAh6r4KslY+PrZXlie+vH9/Wr5/OdoKfsGb8+5e31uNbKyIyAAURgKyoqqr+K3F8MoAMAAJAAIAAFEJ2m/LXR5PXiAZ7w/r1xvZh4ziPd+e/DdHVqHF8MgAFAQr6QzuhxpE6IgOAAKCgFtqRFU7pOiIDCAAK6gW58S03xKUWNDqSTZlGTT7tyPl02ekjA1AQWFBtyofaiPdtWGuujpY6+jq5afyuhdNdk3Ykcg6aDXouTURBMDWNmKp6WWs+/jOzNR8ygABA6yrIWhH5LjvUVB25NYaa+XOPGAqCZArS6MinINnU+I5Rfa9ijSjGUrPmtlYyAAVBMgVZqyNNpdRFO6F0FKPaIQNQEERVkE9HXRquUNcFhdIRCkJBEJooy9G+VJU/HZbbnfIptUMGoCAgAAQACMC0NmLWZk1TEcVeC0pZ+ZABKAiiNmJRmjvjVdM5a4cMQEFQnIKseiEDgACgoIBYf0w15+VuMoAAQNlVUIenXZABQAAIABAAAgDOuUyephrjWV2xn/9FBqAgAAAAAIC2/ADlydlaB6Sc+QAAAABJRU5ErkJggg==","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABlElEQVR42u3bMUoDQRSA4VVygbSCYJ1KKytRr+AJjJ1FQLC3sBeEFJbmBJ5B8QCxshYE2xxBK8MImWTG7GZ3k++rFlkEN7yfN0ssCgAAAAAAAAAAAAAAAAAAAAAAoOm2PIL5ers737/X759fpT+vbY+4Xj6AmnXkZb7HwcH0uj8sFt6fmykTIEG2oI3aUsL7w7yUpT8cZ+XIBEiQBDV2A0nxd0sZZ91ftZQcmQAJkqB/5yJ366grBTEvbx8L7zne3yvl94xeJzOfmwmQoM3WSUnH+VE3MlbFzENQ1YedKtw/T7J+HnN10jUBEsTyCUoRpinMUVuyk5KO2BbUOxtMrx9urk2ABLGag1hsI8o9vDT58BW6vL3Luv/w9KJYvD1OTIAEkZ6gTc5RboJC4XbkXZAEUcpBLByf8PCVkiNMgA+AJROUkqM2vguK/o1Pw9nboHdBEkQdB7Hcw9o65Sjle0cpuTYBEkSlCYrlKNTkNMVS43/EJIjWJSg3Tblyvx29zMZiAiSItUlQFSlbZTpMgAQB0HI/1HqJXFmPT+MAAAAASUVORK5CYII="},"rabbit":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACCklEQVR42u3dMUoDQRSH8Y3YCYJgZTAHMNZpPII38Qim9gqeRM8gpI4eQNFKEARrrYyjZCATd5KZ3d9XDUsYFv68j/d2dsmgKYyT46PP7/XD08ugtv1T2WkggD4zKOEmQi3M5vPF9cnpadOGLnLvrwIoCNUpKKaF5nb2sz6frK2L3PurAAqCAAQAAVTObhGdzwr8GaCWPs/Jvb8KoCBUraAo4XAUux4MTcXtrwIoCAIQAASgC9o44fClAiAAClqHcAhKHI5ih+xt7a8CKAg5Ke9Qfks4lKcgCEAAEIAuqD+dTwkdkQqgIAoqSjt7+weL9cf7W+v3k7p/bh2pAArqN8WdiE3HZ4v15d1NdfurAAqCAAQAARjE1hvESsMgRkHo1SD2ixXe4XmdXi/Wh1cXa++jAigIneyCauyInIhREDqpoJJ15NVECkInB7Eav+GK3bNnQRSEKrqg3B1O7N2e3O8U5eiUVAAF6YKqINRL6vUcOlIBFITOKyiml7a6JhUAAXRGQeHwdf/4XEUHogIggKoVFNMOVIAAsAEFhY9kx6Nh6zqKPWr+zz4qAAIoiewnYqGOxqPh0t+nnpqtoqPUr+BTlasCKAhb74JSu6PYH+6U0NX4N1UKQmcUlKO0UzuWWj6JVQECoKDqiGmtxjexVYAABAABCABbYlDCTazSvaQOdDn2VAEUhLb5AsTh5vsSJe6xAAAAAElFTkSuQmCC","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACC0lEQVR42u3dP0oDQRiG8V2xEwTBSvACmtrGI3gTj2Bqr+BJ9AxC6ugBFK0EQbDWyjhKBvbfbGayv6caFhw2fLwP35cZYl1lxsnx0dfP+vH5tS5t/7bsVFCAKVPn8BKhFhbL5er52WxWDaGL1PtLAAWhOAXFtFDdLX7XF2eddZF6fwmgICiAAkABCmc3i86nAf8GqLXf56TeXwIoCEUrKEo4HMWeB0NTdvtLAAVBARQACqALGp1w+JIAKAAFdSEcgloOR7FD9qH2lwAKQkryO5TfEA7lKQgKoABQAF3QdDqfHDoiCaAgCspKO3v7B6v158f74O/Tdv/UOpIACpo22Z2IzU/PV+ur+9vi9pcACoICKAAUwCDWbRDLDYMYBWFSg9gfGtzheZvfrNaH15ed95EACsJWdkEldkROxCgIW6mgnHUUvVkdYBCjIExrEBuRJhpM8SMeEkBBFDRat9M28jFid3tS3ymSAApCEQpKMWSFemn7PGcdSYACUFC2xPQyVNckAVCArVFQ2Pk8PL0UNxBJgAKgOAXFtAMJUAA0Y7BD5tRdUJ+hrO07xA7oHcpTELJVUExHKe78NNFRH/W5mkhBKGIQixHGNrxL0/Duzdrn4d/26Wpyu5UtAQpAQdkSU5kEQAEoaIM66jMYSgAUYFIKatvJjPnT8RIABdg09dQ+cJOOyH/QoCCMxTeKSunBq63vpgAAAABJRU5ErkJggg==","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACK0lEQVR42u2dQUrDQBSGE3EnCIIriz2A6bobj+BNPIJdewVPomcQuq4ewKIrQRBc68r4LH0wk8zkvUy+bzWEEgYe/8e8ySStKyMuzs++f8fP27e6MsZqPgcVmEIBjKmtYr7ebNrry8Wisoi/h/mQABSEgkxiXj2s/8ZXy8Hi720+JAAFUQCgABQAjDgcdOUTwE5DlGR/xtt8SAAKgqwKUpHNjnZdNEFTmA8JQEEUACgABYBJrIIyN30eHu6TAAoAfhUkm5rIZkeqRqLt1eSeDwlAQeBWQXI1IrXQZys4x+9D4KE8CgIKQAGAAhSKi9PR3uB0NAqCYhQUq52j45N2/PX5kXw+sfenEUNBkBN3T8RWzWU7vnm8H939SQAKAgpAAYAC0Ih1a8S8QSOGgmBSjdg/As7qvK/u2vHp7XXn+5AAFARFroLGuCLiiRgKgiIbMQ0POrL6bBoJQEE0YpNd7ZAAoABFKig32tmePmeKQt41YzsaBcFkFST1Enu9j452mjU+WYaCYDoK0vSSatVEAoACFKMguf/z9PLqNvIkAChAMQrStAMkgALAAAqS+yHNfLZXR1oz1cxn7Vjbe9G2mmPxvBIjARQABSUhREdSO7GfNYvVUexb8FaHB0gACkJBydF0lOopUp9VjXYEMeSjrzyUR0EwCgXljq3UiKTPSsbq0/ckAAVRAKAAFABKXQUNucqyaqZIAAqCrrj7362Q11rH+H9hJIACwD5+AF4/CbPRtS/BAAAAAElFTkSuQmCC","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACHElEQVR42u2dT0oDMRSHZ8SdIAhdGewBbNe9hDfxCq69gjfxEl2PCi4VuxIEoeu6MsbC00zz72XyfatQJEx5/D7ykkntO2VcXpzvvsfrYbCfr5ZLO3583fS55knNUQcUoGV6DQ8h6aK7X/+Mr1b/aiTWPCQABQEFoABAASgAUAAKAJNsxLyaJgmhmYo1T86mjASgIBRUHPaCAAW1ynHtX8DVDgkACoCCMiMduJMAoAA0YoErmV/NVCQkTdGIoSBoSkHivk0h2I5GQTB5BWnTjgYdkQAU1Daq94JOTs/sePv5UXweEoCCoCkFGWPs+PlpKD4PCUBBUJ2Camm+XPZO2XYpmzISgILaJsk+h8+7OrXsBUnE0hEJQEEoqOrVzvvNnR3Pbq+LaCpERyQABdGIVU1O7ZAAFASTUZB4vbSx5yEBKAgFqYq/S863o0kACoJmFSTtpbinUSE68tm3KXXdlQSgoLYpdiLmo4LUq6AQHXEihoJArYJClDVWOyFvPmu4skoCUBCNWBW4qhn7Nz5qenh5s+PF3CR9HZEEoCAovgoau/LxUZCEpCCfORdzk3R1RAJQEApS24iFaCcFKXREAlAQjZha3NULqyBAQSioIh357P+4etnbC0qqHRKAgqA6BfnoKOS3gHJqhwSgIKhaQT5vOI893Oe3o1EQoKADkP6PGAkACkABgAJQAPiTXtsDxbockfOSBQlAQXAoX/QM+i1rfM8aAAAAAElFTkSuQmCC","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACG0lEQVR42u2dQUoDMRSGO+JOEISuLPYAzqxn4xG8iUewa6/gSfQMQtfVA1h0JRQE13Vl+hAfJp28Jpl83yqoxIGf/+d/00SbSSIuL863P+vlarX7xuNyt77u3bLvOrd+Wb83qfePxdEEkoIACIAAgAD1cpxF8/FA/nzfddu/Gov1/jiACIKiI0hFDkfa18XQlN3+OIAIAgRAAEAAWtDBkcMXDgAEIIL2QQ5BgcPRr3c40ffHAUQQWNKk+sVDXh1bwIfyRBAgAAIAAtCC6mk+OTQiHEAEEUFZxc7J6Zlbf31uoj9P6P7WcYQDiKC6MXkdPeRTqkV75da3Tw/Rn816fxxABEGSCCplyArF+tQ0DiCCGMSIIE8shjIcQATRgvLF4wzPx+Lerad3N3vvgwOIIBh9C5ItosSmRAsigmA0LSi3OEr1PDiACEIAQAAEgNpa0JCmoZ3tGXKmKFUTwwFEUN2YHE30ORcUankZL6GExpF23ZWjiUQQFNeCnl/f3Lqdzw4WOz6tyQcuaBBBUEQEyeYjY0eLI4vLFzgAEKCqCPKJHYtmggMAAcaCybkgnziSQ1no9dVQcriOigOIIDCNIJ840t4FWbyazjl2cAARBFEGMQ1p53Y++/cf7li0GhwACFBtBGlxNAT170IrlHIBBAcgABFUHFqslfjfNHAAAiAAIAACQCKaHB7Cp72EDnQWe+IAIggAAAAAIAbfEgHnGZd+H3sAAAAASUVORK5CYII=","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABOElEQVR42u3bQWrCQBiA0aTkCK4K3QotrnOJ3qRXcN0r9CZeIutQwa3gqneoC6lkYTCpM5OMvrcSkRGN/8ckxKIAAAAAAAAAAAAAAAAAAAAAAADmrsz9A7y9PP+GXvN7fygvrd99PpQnv8FpOQASdFt2mrYNvn69WhWX1u8+PyRfJkCCuJsE9WZn04R/s/c6SL6G5MgESJAEZX0CFWMXFGM31ZcjEyBBEjRJauacjpQ5MgES9NiqpCdNmAAHgDgJyjE7y9frl5d32/bfrzcBEkSyEzE7n5Of9df58eLz4+pJmQmQIAmSnQRcC5Ig7IJmkh0TIEH8qXwF6bNjAiSI4LugR9gRuTtagsgiQX056srllsJb8mICJIjJEzQ2TWON/Q/XEDFSYwIkiFklKEbKUqbDBEgQAJk7AlI5aIftCnIJAAAAAElFTkSuQmCC"},"snake":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABjUlEQVR42u3boU7DUBQG4I7wFDRIDAkCEhRuAj07wRPwDCjsLE+AWIKaxqBQBBAkGCQJnicYrhlZuvW0ty1j36cqui65zfnz37ssywAAAAAAAAAAAAAAAAAAAACASgaWYNnh/t687mffP79Ca7pjufvlBfRs1xIsx87JdFT/QePZPBJHJkAEiSCxsyJ2bs9uiuuLx8v190xjcWQCRJAIEjsr5HleXA/vRqF7fj2/JI5MgAgSQfQYgyZABG23waaPcBONznwqmEy+TYAI4n+0oGTHxR0aPj+YABFE8xZUpXVEf4yOftemxM7LeBZaExMggrSgNK1j4bg1Gk2b2HBMgBdAZxuxt6eP4vro9CALtZSSaErVcK6Oz4vr69f72veYABFE7xuxbW4jqWLKRkwEUTuCqsRRl40i+l2L499G4xJBIoheNmKLutzIRGOn0pF4ycawr9ZnAkSQFrRWdIPWxvlMWcNp45e4JnGkBYkgkkdQ2ai23SLCDScR/5QXQfzZCGpjbFONswnACwCgsh+EbZjT5M226wAAAABJRU5ErkJggg==","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABi0lEQVR42u3coU7DQBzA4Y3wFDRIDAkCEhQOgZ6d4Al4BhR2lidALEFN41EkIEgwSBI8TzBcU7Jsu2vvel34PlVRyij5/3JXNkYjAAAAAAAAAAAAAAAAAAAAACDI2C1YdXx4sGz7tR9f31H3dM/tLssvoLB9t2A1O2fzSfsLTRfLmByZAAmSINnZkJ2Hi/v6+Pr5Zvs587gcmQAJkiDZ2aCqqvr48nESdc6f66/JkQmQIAmiYAZNgAT9b+Mhj2cqzVVHsmc+AWazHxMgQQw/Qbmz8DpdbD2n1Pc1ARIkQcVXOLlXI7GJ6PJ6mtf0FzEJoniC+tz4DGGlJEESRIygx9Fdns90yc7t6VV9fPf21PqcLq8zJE0mQIJIvgraldVLqpTlWE1ZBUkQSVZB7y+f9fHJ+VGRLHTZKOXOjgmQIJIkqM+VT2x2gj571Xj7X+xmsM+VkgmQIFpvxHI8n1m3won9yOcQNpU2YhJE1gSVGtVUcr8xQIIkiCQJChnbLvrMTp8/o3/WIUEA7IhfPOCi1522GLkAAAAASUVORK5CYII=","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABfUlEQVR42u3bIU4DQRSA4SmBS9AgMRAEJCgcAl1bwQlweBS2lhMgmqCq8VhwXIAEzwmK27QpW3a6M50hfJ/akNLCNu/P6y6EAAAAAAAAAAAAAAAAAAAAAAAA1G7gFKw6Otifb/q97x+fUed0x+kuyxtQ2K5TsJqds+lo8ycaz+YxOTIBEiRBsrMmO48XD83x9cvN74+ZxuXIBEiQBMnOGsPhsDm+fBpFPWbp+VtyZAIkSIKixrZN7DWQbaam5gyaAAn63waptoXX8ax4mpJdz0lkMvkyARJE/wTt3R43Xz85P4x6gcU0pcpR24ZTQ3a6ZNkESBA/Jij3FtFnU6ptw0mVXBMgQRIUNfJ3p1fN8f3b89a2hT7Z6fIzp/q9JEiCyJogJEiCSKf1jtjS+CzcUO6SoxybUqrXyr1xmQAJIskW1GU7KjW2uTcT/6AhQVSboFQf3HJcn6nhDwNMgARRJEGlNqUcN/1NgATxpxOU4wNOqg8+JgBvAAAhhBC+AcxcmyuOALB7AAAAAElFTkSuQmCC","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAB30lEQVR42u3dsS5DURzH8VZqtmuMFmIhJhNPYO3gCWzSx2hsnsAgMfUJmEzCIixGid1sqMl1JG31uu255/R+vtMdLtr88vvm/69zabcSY2tjfRTrZ728vbfrfr8rLQigyXRSU83u1XG8F9EbjupWkwZQULOJOgWE2omqmpI89obRdKQBFERBtFOjjjSAgijIFGQKoiA0QUGTdBRSVk1P96/F9c7+5r9VE+KzIArC0ito0WpKTTUaQEEYRye1FxRqYRG/oE9BOxogACSroLJUWcQ0AAKgoIrkqB0NEAAEIAAIwBRkEdMAAVCQRUwDKAgCEAAE0DySPhc0y1mgsotYzJPPGkBBsIhpAAQgAAhAAFiaKShcplbPtovrz/PnVpklTgMgAAqqSKgdDYAAKCgyi36mTAMoCBQ0hRy1owECQNYKyvGvL2qAAJC1gi4PLorrk7vTud+vARSExipoluOI3W63uD66/nsKmnT/r+8f/AeNuo4pagAFCQACEAAsYtOZZfKpcr8GUBDqIPtnxMriGTEIgILmqKPB4KO47vfXstCOBggAWShoko5CbvYOf5avh9uxX5uadjRAAPgmm8+Cyp6CTlk7GiAAZD0FhZPPJMKJyBQEAVBQhKXMFAQB5MYXsiiWrto7BjsAAAAASUVORK5CYII=","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABjklEQVR42u3boU7DUBQG4I3wFCxIDAkCEhRuAj07wRPwDCjsLE+AWIKaxqBQCyBIMEgSPE8wXDOydOtpb9uVfZ+q6LrkNufPf++yXg8AAAAAAAAAAAAAAACArupbglXHhweLsp/9+PoOreme5W6XF9CyfUuwGjtn01H5B41ni0gcmQARJILEzprYub+4y66vnq833zONxZEJEEEiSOysMRgMsuvhwyh0z5/n58SRCRBBIogWY9AEiKDd1u/6CFdR6cyngMnkxwSIIP5HC0p2XNyg4cuTCRBBVG9BRVpH9Mfo6Hd1JXZex7PQmpgAEaQFpWkdS8et0WjqYsMxAV4AjW3E3uef2fXJ+VEv1FJyoilVw7k5vcyub98eS99jAkQQrW/EdrmNpIopGzERROkIKhJHTTaK6Hctj38djUsEiSBa2Ygta3IjE42dQkfiORvDtlqfCRBBWtBG0Q1aHeczeQ2njl/iqsSRFiSCSB5BeaNad4sIN5xE/FNeBLG1EVTH2KYaZxOAFwAAAAAA2+oXcAqY0+U5lHgAAAAASUVORK5CYII=","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABMElEQVR42u3bQWrCQBSA4SieQujSjeCm0At4gq4KOWGhq5ygFxDcFLpxKXiNdlWMmGBL30wm8ftWCpLghPczI1hVAAAAAAAAAAAAAAAAAAAAAABA6WaW4Nr6Yfn18/rzeEq6RnPLPSwPYGCLMWYhtcfX5/Obuum8b1SaTIAE2QWNIjUXWSjAvm5CcmQCJEiCispOaalJnSMTIEEOYnebnfeXJuQ627fug9tvcmQCJMguyG7HLkiCmGqCZMcESBCZEyQ7JkCCyJyg/2TnY3e4+ZnN0yr8y7fv+9fr2wVJEIMnKHV2hpIzRyZAgiRoFLugKWXHBEgQ4QmKylGKTEUd4vwWJEGMIkGpc5RTiuyYAAkiW4L6ctQnZ6baeenjb6oSxGQSFJWpKKnzYgIkCICCfQNb6HW0JtD0lgAAAABJRU5ErkJggg=="},"ninja":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACAklEQVR42u3dsUrDUBiG4SjVRVDJJIJODuIFCK7egCCC4OaiVyB6CYKriy5ugiCCm5Or4AWIg4MoiJOI4KKDbqWCoU2TnCTN804hJKcJf7+X/+SUNIoAAAAAAAAAACicobpc6MLM9E+/5949v1T2Pod9BxWAgorUQtr4J405MrXY93V+v95WVk0SoAAU1Ld2Lubnuh6/ev+QavwsqslLTSE1JQEUREG5d0G9qKkudCq0CB1JAAVRUC4Mqo4oiIJQiy4o7aQs5IQrywTNRIyCUCkF9aKdpOc/N+cHqT5rfHGjvf1xe9r3TWYZZ2ltRxdEQSiMVtoTOmO4GkU/3Y7Jspgex3F7+/HqMCp7HAmgIJSuoCTVQAIUAAEmYlno7Ig8C5IACoICKIACoDldUJU7opCdjwRQEEpXUBV0VJZ2JICCEExBvayIVa0LSsKiPAWhFgrKq6s5Ptr/d//W9t7ATNYkgIKaTasuF1qWdiSAgtAoBXV2PoOqHQlQAFRKQUkTrrPJt2DXsP4eSwAFoTkKStLOxO6WBEABKCgkfydcsQRAARpD0EX5k8vr9v7NleX2tkV5UBAFBaCI90IXoSC/jqYgDKSCelHT5+hs1+PHvp66HpN2HL+OpiCUQavuN5DXu4kkgIKgAAoABVAAKIACIBSVe+thXn+PWMTfLEoABSFvfgFDyKr2uMjNPgAAAABJRU5ErkJggg==","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACAUlEQVR42u3cQSsEYRzH8SFcFNucpDg5yAtQ3oaU8gJ4BeIlKFcXXoBScvYOlBcgBwdRcpKUC4d1sj3KZHdnn2fGzOd7mrTGrJ/ft/9/Z22WAQAAAAAAAAAQnbH/cqErC/PdYb/35vGpts9z3N+gACjoP6hmcm516HN+Pl/XVk0aIAAKqmQyKaKMakalppSa0gAKajcTZbRzsbwU4ZJe0j37zt/Xv55l3Zg60gAKoqCBCGsY1jMkjpo0AAKwiA08Ba3f3lW+cJVZ0CxiFIRaKahIR/1wdX440PlnVrd6x2/Xp0NfZ5nzrG3sRtWRBlCQRWxo+qlkmZes8zzvHd9fHmVVn0cDKAgCEAAEYBErv7h5LUgDKAgCEIAA0J4pqM4TUcrJRwMoCJUrqA466ufd0SHuiFEQTEENm5Q0gILazUTsH1DmpvzJ8cGvX9/e2dcACICCUk44TdKOBggAyaagMpNPU7WjAQJArRRUtHCdddL91/zma64BFIT2KKhIO7N72xoAAVBQSn4uXNVMI1V9fJkGUBAFVTL51O11nvepxd7x9MdDVO1oAAXhm+jvCyq6KR9WvpPPVf6LeH15piAKQvOmoLDCRToK6x8SqiDGtKMBEECrFrFRqWxUk5gGQAACEAAEYApKP8msLGTdQR6vARBAExlr2xPuZynzYR0UhFR8AXhdnhjfrv7cAAAAAElFTkSuQmCC","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACGklEQVR42u3dv0ojYRSG8VlxbQSVqUTQykK8AMHWG1iQBWE7G70C0UsQbG20sRMEWbCz2nYhFyBbWIjCYiUi2GgRqw0j7Jj5P9+Y31MNYWYy4eR9OOfLJIkiAAAAAAAAAABq50tXLnR5fq5f9Niru7/Bvs4x70EFoKA6tZA3/mnn/Dq7Uvg6X+97wapJAhSAggpr5+fS4tD91/9c5zp/GdVUpaYmNSUBFERBlXdBWdTUFZIKrUNHEkBBFFQJn1VHFERB6EQXlHcoa3LgKjOgGcQoCEEpKIt20tZ/fp8f5HquqZUfg+2n3mnhF1nmPKvfd3RBFITaGM97QDKG61HUH7ZPmQ/T4zgebN9cHkZtn0cCKAitKyhNNZAABUADg1gZkh2RtSAJoCAogAIoAEanCwq5I2qy85EACkJjCsq7HN3W3dFtrWtJAAVR0KfvcHRBUIBQGQ/54o6P9v/7+Nb2Xiudm/uCKAgjpaAmtZOlW1uOev2qdSQBFERBwXY+dWtHAqAAFPTBwHU289DYNWw8xhJAQRgdBaVpZ3p3SwKgABRUhnffEUusn6TxfuCKJQAKQEF1cHLxa7C9+W1tsN2VD+4lQAFQNa19RyxJaHdHZ+nuJICC0DkF5VXT88TC0GMnX24L71+3XiSAghDUIJaluyjz+0JlnlcCKAgKoABQAF1Qd0kbskLrfCRAAfCPoH/1sI6/SpQAKEBIvAGajK3xUWg3tgAAAABJRU5ErkJggg==","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAAB50lEQVR42u3dMUoDQRiG4ayojSBhqyBoZSEeIOA1giB4D09h6xkEQay9gZADiIWFKEiqEAQbLWJlGCFLskk2M+s+b7XFZDLw8n/MP9nRrLVGjvf3xr/PD7eXpT57cnoxeX58e89izF8FGy1EhQACCAABzSWL9cXhjmWr05065nvQX3hnUvX8KkAEgQACQAABIIAALMpmXRYaNlYpr6dsQ6cCRJAIqgVF5zmxoubu6HDq+F6rNS4TRypABDWbLIVyjhUv4XF0EUVR8yd2np7tgkQQ0oygMHbmKeeUCaNmmeZLBYggEEAACGhyIxar+SrboGnERBD+TSNW9tLEbvd88vzRv154DcvME17cCCk8ji4ZRypABDWbpH8Ry/N88vxyfxV9njBSwl++isaoABGEWkdQyqzqQocKEEEasbVRx7Ogqu+OqQARRAAIIABN2AWlvCOKdWteBYggERSdWHHkj3WAALsguyCIIAJAAAEggAAQ0DCSeC/opj2MvobeQAWIIBBAAAiwC1o3Z6NcBYAAAkAAASCAABCgEYvFaDj7XLidd9Y2jwoQQaiS5N6O/tw+mDl+5+t15piy83g7WgTBLmgBwuhI7R/9qAACQAABIIAAEEAAppGltqB5mql5zm1WNY8KEEGokh9PKp3yRODqoAAAAABJRU5ErkJggg==","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACN0lEQVR42u2dv0rDUBhHo1QXQUsmFXRykD5AoYtDX6BQ6uLWpV1ciz6Ag+DaRRc3QRTBzcnBRegDiIODKEgnB8FFh7jFW8klaXL/xnOmUGJ606+/w3dvkhoEAAAAAAAAYJQZXwZaW1uN8v7tw+ubs+c5y3eQAqAgH1Qzt1zPfczv8chZNZEACoCCrHQmMoqoRpWaTGqKBKCg/02liHauNjc0DOnd3NlX08ffDoJIp45IAAqiC1LeBelRkx3aj09auyMSgIJQkNYuaOWgn/j61u6Fsx/K3XA7dZ9GZ6BERyQABTERmwoxbuIk5f7ySHnMF+s78fbH6Cz3Sao6DglAQWBdQTIdNTqDWEeyJeUs2hEJwzDefr4Z5h5nkeOI3Zq4fM1EDAUBBaAAQAE8R9kVHnGNSNYFiV2EyYvvqqALQkFAASgAUIASUbH1xq51RLbGQwJQEAqygjiRqQWjyEb8s9wdTQJQEOhEy8MHslsWJ7STYe3IVheURZskAAWBs12QqqieHB8mvt7r7xvr0EgACoJSTsSmRbd2SAAKAhT0p/Mpq3ZIAAUApxQkm3CdV809Nd8ekwAUBCVXkLgEfXp9m7jP0l6PBAAFQEEmmZxwhSQAKAAK0t35dFvNeNvHhzVIAAUALxQkXuDutpoRHzkJoADwixM/Xy92Sp/z66n7L3y9pO4z7XFs/ZQ9CUBBdEFeI7vjmgQABaAAQAEoAFAACgAUwFW8+VeGssmX7uOQABQEAAAAAKCaH+G5o2tgmT8VAAAAAElFTkSuQmCC","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABTElEQVR42u3cvW3CUBSA0UcUdkCR6FJABkDKGEFhFKagZQ7YgTIDQIp0kaLskIJUWK/AAhv/PXNOZUUuQI/76VqChAAAAAAAAAAAAAAAAAAAAAAAXGWQ+ht4GT8dT9f775/k3s+Dz6ADuGuPqWdnM3nO/j4P4Xju/i6nyQQ4AFtQb7agOEex+edX668zL4MmQIJsQb2Rl5q8NDX62qINLc6RCZAgCWp9e7nFcDTLrv9+P0wADsCD2DWpidPRV3ESPYhJEI0lKM5O11KzWy+y6+nb8uL9h+2q9P2x1/dl8CAmQdT2INbl7BTNRVX3mwAJorEtKMUEeRDDASS9BcmOCXAA2IKS23xMgARRyRZEueyYAAmi8i3oHjaivO8d3fIDEBMgQRJUqxS/F1RHakyABNFKgoqmqag6vh3d5M9aTYAESVDS/LMOHAAApfwDC5Zk1J+AN7MAAAAASUVORK5CYII="},"plumber":{"idle":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACPElEQVR42u2cvUoDQRRGoxgrEcRCcNHOIooYG8FiBcEXUCwkbyCC2FhZhBRWNiKIbxAsxLyAIJhCsDEimsJOUbAQQaxMoV2cwC4z+zMzmc051bIMdyf75X7cuzuzuRwAAAAAAAAAAAAAgHb6TF5semL817Ub9PjypvUe9fMftAsCZN2CRNvJV3znblCrXNdqR2QAFtTbDLg46XrhQzrGb46SAYAAvWlBLjZcUX9XWhURGYAF0YjRcFls0MgALAgBAAEQAFyvglQaseuzg0hxhhdK7eOvm2rs+SSJs7i+G3ieRgwLgjTQ/jg6qu2IeJ7XPm7W7MQR5x9mR2QAFgQIgACAAFRB6ZKk8tERhwzAgiBtjC5NTNKU2UJsvliaiAWBcxYUZkciojVtbu0Zm8/J8X6g1YiwQQMLgsxYkIo1FccGjV238f5jzGrIACwIrDdiYeTXLqRxrkq3seewVJ2Xjmmdr0jH0IhhQeCEBUVeKX1XDjxd39huHyfZ8yXuKfNPj4IHzVXkNqVhyyoZgAX1Nl39RqzDLhQsQikOGQAIgACAAAgAXV8FqTRrZAAggMtofxb08PwqHV/caVq/EY3DgnTMzOT/Rg+eBWFBgAAIAAhAFaReEYWh8lJeN7yUx4LABtqfBYWlbTd/WdHkMkUyAAuiCrKOaEcjs6vS8Z/3NemYqHFYHY0FQSarIJMVi4vfrCYDEIAqyHrlszw1FDvO5dN3Lu04NGJYEGS+CupM8/jVi544ZAAWBAAAmecPYeKlhtU6OasAAAAASUVORK5CYII=","walk1":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACUUlEQVR42u2cMUvDQBSAU1GnIoiDYNCtgxaxLoJDBX+C4lC6OUpBXJwcQgcnN6E4upUOQn+AgmAGwcUW0Q6OguAggjiIDjo1vUJDkubu0iTfNx31eknz+j7ei7kaBgAAAAAAAAAAAACAcjI6D7Y0P/cXtwv09PKq9BqN8R2MFgKQdAWJ2pmoFmN3gX4tW6mOyAAUlG7G43jS9uK755xiZ4YMAAKQTgXFseEK+rlkVURkAAqiEaPhirBBIwNQEAEAAkAAIO5VkJ9G7PbiJNA6U2tlZ/x5Vx/6fMKss75zOPB1GjEUBDJQfjs6qHZETNN0xp1mNOuI5++mIzIABQEBIABAAKiC5BKm8lGxDhmAgkA2Wh9NDNOURYXYfPFoIgqC2CnITUciopr2KkfazuesdjxQNSJs0EBBkBgF+VFTYXZS23Fbbz+B5lMFoSBIjIL6HmXcvvKcf1O+H/pYG/VV70krVc8pKvaLkQEoKN0ovx0dZrOGXdp3xsXH4fd82aXz3jqNUzIACECyFRR4s0Z78Mt9uvBRpbgxatohAwgAEAACAAQgDY2YNNqW0uVbuw3POXnLJANQEBAAAgAEgCpIYnVROOhEfiHyC94VDv+UR0GQ3kZMI6ofRyQDUBB00bpBQ2R6ecsZf+UqkV+I7HPNGX88NLXpiAxAQVRB2ioKNx2J6S8iqkAWovrIACAAiVeQqJ3NXLb3h+9Lz/deS2qORvm3rMkAAoCCtFVBhhFMBSqaoIIP9RmiKg35P1lPBqAg6JJJ2wcOWhFxLwgFAQBAQvkHjvKeiDfhyI4AAAAASUVORK5CYII=","walk2":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACPUlEQVR42u2cv0tCURSALbIpgnAIktoaNCJbggaDoH+gaAi3xgiipalBHJpaIojGNnGI/AMKgt4QtGREOTQGQUME0RA51KZX8HHvfb/uu77vm55yvV7f8Xycc33PVAoAAAAAAAAAAAAAIHQGonyz/OTEn20n6Pn1LdRzNMh30CwEoN8VJGonXSlad4JaZSdUHZEBKCjZDNm4aCf3IR1TbGbIACAAyVSQjQ2X7ucKqiIiA1AQjRgNl8EGjQxAQQQACAABANurIJVG7Pb8UGue0YVS+/jrrup5PX7mWVzf6/k8jRgKgiAIfTtaVzsi2Wy2fdysm5lHXL+bjsgAFAQEgAAAAaAKChY/lU8Y85ABKAiCJtJLE/00ZaYQmy8uTURBYJ2C3HQkIqppa3s/svWcnhz0VI0IN2igIOibKkiFwvhwZB++8f4bmWrIABQEkSlI+zLFh7J0yE3p3vN6lqrz0jGtixUjOiIDUFCyifV2tLOx0z4uPmV8zHPWmad27LlyYy8IBUGiFNSli7lKMPO4oFKt5csO94ihICAABAAIAFWQIo3NmnRMYbcpn0hhv4gMAAJAAIAAEABQJhY/yqfXroyfiMZRTjpmZqpzrxl7QSgIrGjE3FK1X//WjAwgABArBdmCWOHo6pQMQEEQ20bMT7M2Nrsqfe3nY93z+LD1QgagILCiChLTX7dBW54e6Tz4uZSOv46BdsgAFARWNGIFBaV06eXl20gzRQagILC6EdNt0GzRCxlAAAAAIMb8AxrFnXCd8KFAAAAAAElFTkSuQmCC","hang":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACK0lEQVR42u2dPUvDQByHE7FORRC3im4dqghOQoeAgl+g0kH8BlJw6+QgDk7dhOI3EAexH0DBoYPgKtrBTdFNBHEQOuhkekPC5ZLcGz7PdOD1f8Ef/4e7pC9hoJnlxdrP3/jh+VXptStLC/H48eUt9GFdVaYCsAoBEAABAAH8X0KTi4k7k8r2deKc8eVW6TsQW+vSASgICIAAgAAIAAiAACCJaZcvTjxA2VqX29EoCHQSmmznylHk3T9ofDgMdOqIDkBB7IK8Zth4j8fRaJ4OAAJAQboPUGna0a0jHQc0OgAFcRDjwGXxgEYHoCACAAIgAPB9F6R6ELu96EnrzK7vxuPPu7Pc16Nap9nuSudwEENB4KyC0nSURTsijdZEBaNBL/c1FKkj6ognYigIykb7EzGxbZvtbm4dmUS3dugAFATGFFSEjdpMPN7rHCTOOe0fS+eIdegAIAAUVCJp2qEDgAB8ILS1cJF7RL4fvugAFATWFZSmIxEdakp72mVSO3QACgKndkFp3+FjEr4vCAWBDZy+FzTc2Y/H0fmJ9Tp0AAoCdkHsgoAACAAIgACAAAgACIAAgAAIAAiAAIAACAAIgABABeceylef+tI5X/WOsTp0AAoCnTj37ui51ZZ0/sf9QDpHtQ7vjkZBwC4oB6I6bP3oDx2AgsA7BYm62KxXJ3/4vpK+9iZD/bUMdQJx3cDcb4fRASgICIAAgAAcwOlPymc5fJmsSQegICibX22gsTmhMRPQAAAAAElFTkSuQmCC","jump":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAACJElEQVR42u2bsUsCURzHz7CmCMIh6MitoSSyJXAwCJqDwkH8DyJoc2oQh6a2IBrdpCESmoNAh6AlItShragtgmhzqCl9Bx7nne/du3d+PpPI+fPd+/r98vsdT8sCAAAAAACAUEmE+WWrS4u/pm1Q5+1D6R5N8RvUCwLEPYLE2Jmu5o3boF6lpTSOcAARNNkkTVx0a+XT85p8N4UDAAEmM4JMHLj83pesjggHEEEMYgxcGgc0HEAE0QVJiZ3263v//WytyM7iAAQA1V2QWwS58f1Q91V/brMU+LOy6oifFcmkbbogIgj0dkGi9TJpe+gg1szsBq5v2wObdxunWuqIkZUrlKXEDg4gggABEAAQwPQuSDXjdD4q6uAAIgiMi6Ct9o2UoUwX4vpxABEERndB4rMUkfurQZdycHgc2nouzk+Gri3MQwU4gAgigrQgPs7NFcr9R9nZhRntkYgDiCAICyX/EXM7HS3GjuMo4/6tZ81m6TH4MFXf8Lymd73jKzZxABEEke2CZFm1VTzqv863U2PUqQ3qXJ5piRocQARBpAaxUXDExXpVTh0cAAiAAIAACACR74IcPFVwACAAAgACIAAgAAIAAiAAIAACAAIgACCAsSSisAjxmOL82p7n9V/PDc9r/NYJ8ywQDiCC4J+k6TfgduIaBwAC0AWN2PlsL88GrnP38mPJrsPpaCIIYt8FOW0evHtRUwcHEEEAAAAAAAAAseQPBoeXtwZdw1oAAAAASUVORK5CYII=","sleep":"iVBORw0KGgoAAAANSUhEUgAAAGAAAABgCAYAAADimHc4AAABT0lEQVR42u3bMU7CUBjAcTRwCRMPIJujA05eQMLkDYhzJwfD7D0Y9QJOegA3OQCJl3CAEU1eY0tf+1rf7zcSFLB+/3yUMhoBAAAAAAAAAAAAAAAAAAAAAAB9d5LbC56en+1SPO7n9iv4tz71P5iWAyBB3WZnspoleQ7fj+/BHJkACcrb+D/lpWzTMAE4ALaglt4QTeavh03j+SZ8n0SbT5WNyARIkC0oSWp+piOW8t+5MgE4APlsQb/OvbSQmibe7j46e6yrRRG83bkgCSJ6goaYnYvb4s+f3bw8HX3/shxJkASRVYL6sAX5UF6CCGl0Lmgo2Yllef9gAiQIW1CfN6Iqm48JkCCibEFDd72+jJKjutkxARJE9C0ohzdoZdcdNbkk0gRIkAS1qsvrgvqcGhMgQSRJUN001VXl6ui6uvyihwmQIAkaNN8RwwEA4Ch70EVkIyiPfLcAAAAASUVORK5CYII="}};
const KINDS = ["cat", "dog", "rabbit", "snake", "ninja", "plumber"];
const FRAME = 32;                 // sprite frame is 32x32 pt (96x96 px at 3x)

// ---------------- prefs ----------------
function pBool(k, d) { const v = pref(k); return (v === undefined || v === null) ? d : !!v; }
function pNum(k, d, lo, hi) { let v = Number(pref(k)); if (!Number.isFinite(v)) v = d; return Math.max(lo, Math.min(hi, v)); }
function pStr(k, d) { const v = pref(k); return (v === undefined || v === null) ? d : String(v); }
function P() {
  return {
    enabled: pBool("enabled", true),
    character: pStr("character", "all").split(" ")[0],
    count: Math.round(pNum("count", 1, 1, 3)),
    size: pNum("size", 1.0, 0.6, 1.6),
    speed: pNum("speed", 1.0, 0.5, 2.0),
    onHome: pBool("onHome", true),
    onLock: pBool("onLock", true),
    onApps: pBool("onApps", false),
    batterySaver: pBool("batterySaver", true),
    roam: pBool("roam", false),
    offX: pNum("islandOffsetX", 0, -60, 60),
    offY: pNum("islandOffsetY", 0, -30, 40),
  };
}

// ---------------- state ----------------
let ipActive = true;          // Tweaks-tab switch
let ipWin = null, ipRoot = null;
let ipChars = [];             // { kind, view, iv, zz, x, y, face, pose, anchorTop, beh }
let ipImages = {};            // kind -> pose -> UIImage
let ipTimerStop = null, ipGen = 0;
let ipScreenOff = false, ipLocked = false, ipInApp = false;
let ipPaused = true;
let ipIsland = null;
let ipSig = "";

const rnd = (a, b) => a + Math.random() * (b - a);
const pick = arr => arr[Math.floor(Math.random() * arr.length)];

// ---------------- geometry ----------------
function screenSize() {
  let w = Number(device.width) || 430, h = Number(device.height) || 932;
  if (w > h) { const t = w; w = h; h = t; }
  return [w, h];
}
function islandRect(p) {
  const [W] = screenSize();
  let top = 11, hgt = 37.2, wid = 125.7, safeTop = 59;
  try {
    const sb = cls("UIApplication").sharedApplication().connectedScenes().allObjects();
    for (const s of sb || []) {
      try {
        const sa = s.keyWindow ? s.keyWindow() : null;
        const w = sa || (s.windows() || [])[0];
        if (!w) continue;
        const ins = w.safeAreaInsets();
        if (ins && ins[1] >= 51) { safeTop = ins[1]; break; }
      } catch (e) {}
    }
  } catch (e) {}
  // Dynamic Island phones have a top safe area of ~59 pt (notch phones ~47-50). Scale a little with width.
  if (safeTop < 51) { top = 0; hgt = Math.max(24, safeTop - 8); wid = 160; }   // notch: treat the notch area as the "island"
  const k = W / 430;
  wid *= k;
  const r = { x: W / 2 - wid / 2 + p.offX, y: top + p.offY, w: wid, h: hgt, W, H: screenSize()[1] };
  r.cx = r.x + r.w / 2; r.bottom = r.y + r.h; r.right = r.x + r.w;
  return r;
}

// ---------------- images ----------------
function imagesFor(kind) {
  if (ipImages[kind]) return ipImages[kind];
  const out = {};
  for (const pose of Object.keys(SPRITES[kind] || {})) {
    try {
      const d = cls("NSData").alloc().initWithBase64EncodedString_options_(SPRITES[kind][pose], 0);
      const img = cls("UIImage").imageWithData_scale_(d, 3);
      if (img) out[pose] = img;
    } catch (e) { log("IslandPets: image", kind, pose, e); }
  }
  ipImages[kind] = out;
  return out;
}

// ---------------- window ----------------
function findScene() {
  try {
    const scenes = cls("UIApplication").sharedApplication().connectedScenes().allObjects() || [];
    let best = null;
    for (const s of scenes) {
      try { if (!String(s.class()).includes("WindowScene")) continue; } catch (e) { continue; }
      best = best || s;
      try { if (Number(s.activationState()) === 0) return s; } catch (e) {}
    }
    return best;
  } catch (e) { return null; }
}
function ensureWindow() {
  if (ipWin) return true;
  try {
    const [W, H] = screenSize();
    const scene = findScene();
    let w = null;
    if (scene && cls("UIWindow").instancesRespondToSelector_("initWithWindowScene:")) {
      w = cls("UIWindow").alloc().initWithWindowScene_(scene);
      w.setFrame_([0, 0, W, H]);
    } else {
      w = cls("UIWindow").alloc().initWithFrame_([0, 0, W, H]);
    }
    if (!w) return false;
    try { for (const old of views("UIWindow") || []) { try { if (Number(old.tag()) === IP_TAG) old.setHidden_(true); } catch (e) {} } } catch (e) {}
    w.setWindowLevel_(10000);
    w.setUserInteractionEnabled_(false);
    w.setBackgroundColor_(cls("UIColor").clearColor());
    w.setOpaque_(false);
    try { w.setTag_(IP_TAG); } catch (e) {}
    const root = w.rootViewController() ? null : cls("UIViewController").alloc().init();
    if (root) { try { root.view().setUserInteractionEnabled_(false); w.setRootViewController_(root); } catch (e) {} }
    w.setHidden_(false);
    ipWin = w; ipRoot = w;
    try { whenGone(w, "setHidden:", 1); } catch (e) {}
    return true;
  } catch (e) { log("IslandPets: window", e); ipWin = null; return false; }
}
function destroyWindow() {
  for (const c of ipChars) { try { c.view.removeFromSuperview(); } catch (e) {} }
  ipChars = [];
  if (ipWin) { try { ipWin.setHidden_(true); } catch (e) {} }
  ipWin = null; ipRoot = null;
}

// ---------------- characters ----------------
function makeChar(kind, p) {
  const v = cls("UIView").alloc().initWithFrame_([0, 0, FRAME, FRAME]);
  v.setUserInteractionEnabled_(false);
  v.setBackgroundColor_(cls("UIColor").clearColor());
  const iv = cls("UIImageView").alloc().initWithFrame_([0, 0, FRAME, FRAME]);
  iv.setUserInteractionEnabled_(false);
  try { iv.layer().setMagnificationFilter_("nearest"); } catch (e) {}
  v.addSubview_(iv);
  const zz = cls("UILabel").alloc().initWithFrame_([FRAME - 4, -12, 26, 16]);
  zz.setText_("z z");
  zz.setTextColor_(cls("UIColor").whiteColor());
  try { zz.setFont_(cls("UIFont").boldSystemFontOfSize_(11)); } catch (e) {}
  zz.setHidden_(true);
  v.addSubview_(zz);
  v.setTransform_([p.size, 0, 0, p.size, 0, 0]);
  ipRoot.addSubview_(v);
  const isl = ipIsland;
  return { kind, view: v, iv, zz, x: isl.cx, y: isl.bottom + FRAME * p.size / 2, face: 1, pose: "", anchorTop: false, beh: "" };
}
function applyKinds(p) {
  const want = [];
  for (let i = 0; i < p.count; i++) {
    if (p.character === "all" || !KINDS.includes(p.character)) want.push(KINDS[(i + Math.floor(Math.random() * KINDS.length)) % KINDS.length]);
    else want.push(p.character);
  }
  if (p.character === "all" && p.count > 1) {
    // distinct characters in mix mode
    const pool = KINDS.slice().sort(() => Math.random() - 0.5);
    for (let i = 0; i < want.length; i++) want[i] = pool[i % pool.length];
  }
  const same = ipChars.length === want.length && ipChars.every((c, i) => c.kind === want[i]);
  if (same) { for (const c of ipChars) { try { c.view.setTransform_([p.size * c.face, 0, 0, p.size, 0, 0]); } catch (e) {} } return; }
  for (const c of ipChars) { try { c.view.removeFromSuperview(); } catch (e) {} }
  ipChars = [];
  want.forEach((k, i) => {
    const c = makeChar(k, p);
    c.x = ipIsland.cx + (i - (want.length - 1) / 2) * 40;
    ipChars.push(c);
    setPose(c, "idle", p);
    place(c, c.x, c.y);
  });
}
function setPose(c, pose, p, cycle) {
  const imgs = imagesFor(c.kind);
  try {
    if (cycle && cycle.length > 1) {
      const key = cycle.join(",");
      if (c.pose !== key) {
        c.iv.stopAnimating();
        c.iv.setAnimationImages_(cycle.map(n => imgs[n]).filter(x => x));
        c.iv.setAnimationDuration_(cycle.length * 0.22 / p.speed);
        c.iv.setAnimationRepeatCount_(0);
        c.iv.startAnimating();
        c.pose = key;
      } else if (!c.iv.isAnimating()) c.iv.startAnimating();
    } else {
      if (c.pose !== pose) { c.iv.stopAnimating(); c.iv.setAnimationImages_(null); if (imgs[pose]) c.iv.setImage_(imgs[pose]); c.pose = pose; }
    }
  } catch (e) { log("IslandPets: pose", e); }
}
function setFace(c, f, p) {
  if (c.face === f) return;
  c.face = f;
  try { c.view.setTransform_([p.size * f, 0, 0, p.size, 0, 0]); } catch (e) {}
}
function currentSize() { return pNum("size", 1.0, 0.6, 1.6); }
function setAnchor(c, top) {
  if (c.anchorTop === top) return;
  c.anchorTop = top;
  try {
    const l = c.view.layer();
    // keep the visual centre where it is when the anchor moves (position is the anchor point)
    const dy = (top ? -1 : 1) * FRAME * 0.44 * currentSize();
    const q = l.position();
    l.setAnchorPoint_(top ? [0.5, 0.06] : [0.5, 0.5]);
    l.setPosition_([q[0], q[1] + dy]);
    c.y = q[1] + dy;
  } catch (e) {}
}
function clearAnims(c) {
  try { c.view.layer().removeAllAnimations(); } catch (e) {}
  try { c.zz.layer().removeAllAnimations(); } catch (e) {}
}
function place(c, x, y) {
  c.x = x; c.y = y;
  try { c.view.layer().setPosition_([x, y]); } catch (e) {}
}
function readPos(c) {
  try {
    const pl = c.view.layer().presentationLayer();
    if (pl) { const q = pl.position(); if (q && Number.isFinite(q[0])) { c.x = q[0]; c.y = q[1]; } }
  } catch (e) {}
}
function kf(keyPath, values, duration, opts) {
  const a = cls("CAKeyframeAnimation").animationWithKeyPath_(keyPath);
  a.setValues_(values);
  a.setDuration_(duration);
  o = opts || {};
  if (o.keyTimes) a.setKeyTimes_(o.keyTimes);
  if (o.repeat) a.setRepeatCount_(1e9);
  if (o.autoreverse) a.setAutoreverses_(true);
  if (o.calc) a.setCalculationMode_(o.calc);
  a.setRemovedOnCompletion_(false);
  a.setFillMode_("forwards");
  return a;
}
let o = null;
// Move along points [[x,y],...] ; returns duration. Model position is set to the end.
function movePath(c, pts, speedPt, p, opts) {
  let len = 0;
  for (let i = 1; i < pts.length; i++) len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
  const dur = Math.max(0.4, len / (speedPt * p.speed));
  const vals = pts.map(q => cls("NSValue").valueWithCGPoint_(q));
  const a = kf("position", vals, dur, Object.assign({ calc: "paced" }, opts || {}));
  const end = (opts && opts.autoreverse) ? pts[0] : pts[pts.length - 1];
  c.view.layer().setPosition_([end[0], end[1]]);
  c.x = end[0]; c.y = end[1];
  c.view.layer().addAnimation_forKey_(a, "ip.move");
  return dur;
}
function arc(x0, y0, x1, y1, h, n) {
  const pts = [];
  for (let i = 0; i <= (n || 8); i++) { const t = i / (n || 8); pts.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t - Math.sin(Math.PI * t) * h]); }
  return pts;
}

// ---------------- icons (roam mode, read once per state change) ----------------
function homeIcons() {
  const out = [];
  const [W, H] = screenSize();
  let vs = [];
  try { vs = views("SBIconView") || []; } catch (e) { return out; }
  for (const v of vs) {
    if (out.length > 60) break;
    try {
      if (v.isHidden() || Number(v.alpha()) < 0.2) continue;
      const win = v.window(); if (!win) continue;
      let f = v.frame();
      const sv = v.superview();
      let r = sv ? sv.convertRect_toView_(f, null) : f;
      // icon image is the top part of SBIconView (label below)
      const size = Math.min(r[2], 70);
      const cx = r[0] + r[2] / 2, top = r[1];
      if (cx < 0 || cx > W || top < 60 || top > H) continue;
      // skip views on other pages (their window x is off-screen already) and tiny views
      if (r[2] < 30) continue;
      let inDock = false, vv = v, depth = 0;
      while (vv && depth < 12) { const n = String(vv.class()); if (/Dock/.test(n)) { inDock = true; break; } vv = vv.superview(); depth++; }
      out.push({ cx, top, size, dock: inDock });
    } catch (e) {}
  }
  return out;
}

// ---------------- behaviours ----------------
// Each behaviour sets pose + animations, starting from the character's current position.
function half(c, p) { return FRAME * p.size / 2; }

function behHang(c, p) {
  const isl = ipIsland, s = half(c, p);
  setAnchor(c, true);
  const x = rnd(isl.x + 18, isl.right - 18);
  const y = isl.bottom - 2;
  setPose(c, "hang", p);
  try { c.zz.setHidden_(true); } catch (e) {}
  // climb/move to the spot, then swing
  movePath(c, [[c.x, c.y], [x, y]], 60, p);
  const sw = kf("transform.rotation.z", [-0.38, 0.38], rnd(0.9, 1.3) / p.speed, { repeat: true, autoreverse: true });
  try { sw.setTimingFunction_(cls("CAMediaTimingFunction").functionWithName_("easeInEaseOut")); } catch (e) {}
  c.view.layer().addAnimation_forKey_(sw, "ip.swing");
  c.beh = "hang";
}
function standY(c, p) { return ipIsland.bottom + half(c, p) - 1; }   // standing just under the island's bottom edge
function topY(c, p) { return Math.max(half(c, p) - 4, ipIsland.y + 4); } // on top of the island (partly toward the screen edge)
function behWalk(c, p) {
  const isl = ipIsland, s = half(c, p);
  setAnchor(c, false);
  const onTop = Math.random() < 0.35;
  const y = onTop ? topY(c, p) : standY(c, p);
  const x0 = isl.x - 30, x1 = isl.right + 30;
  const from = Math.max(x0, Math.min(x1, c.x));
  const to = Math.random() < 0.5 ? x0 : x1;
  setFace(c, to >= from ? 1 : -1, p);
  setPose(c, "walk1", p, ["walk1", "walk2"]);
  const pts = [[c.x, c.y]];
  if (Math.abs(c.y - y) > 2) pts.push([from, y]);
  pts.push([to, y]);
  movePath(c, pts, 34, p, { repeat: true, autoreverse: true });
  c.beh = "walk";
}
function behJump(c, p) {
  const isl = ipIsland;
  setAnchor(c, false);
  const y = standY(c, p);
  const x = Math.max(isl.x - 20, Math.min(isl.right + 20, c.x));
  setPose(c, "jump", p);
  const pts = [[c.x, c.y]];
  if (Math.abs(c.y - y) > 2) pts.push([x, y]);
  for (let k = 0; k < 3; k++) pts.push(...arc(x, y, x, y, 22 + 6 * k, 6).slice(1));
  movePath(c, pts, 70, p, { repeat: true });
  c.beh = "jump";
}
function behSleep(c, p) {
  const isl = ipIsland;
  setAnchor(c, false);
  const side = Math.random() < 0.5 ? -1 : 1;
  const x = side < 0 ? isl.x - 26 : isl.right + 26;
  const y = isl.y + isl.h * 0.55;
  setPose(c, "sleep", p);
  movePath(c, [[c.x, c.y], [x, y]], 40, p);
  try {
    c.zz.setHidden_(false);
    const up = kf("transform.translation.y", [0, -10], 2.4, { repeat: true });
    const fade = kf("opacity", [0, 1, 1, 0], 2.4, { repeat: true });
    c.zz.layer().addAnimation_forKey_(up, "ip.zz1");
    c.zz.layer().addAnimation_forKey_(fade, "ip.zz2");
  } catch (e) {}
  // gentle breathing
  const br = kf("transform.scale", [1, 1.04, 1], 2.2 / 1, { repeat: true });
  try { c.iv.layer().addAnimation_forKey_(br, "ip.breath"); } catch (e) {}
  c.beh = "sleep";
}
function behIdle(c, p) {
  setAnchor(c, false);
  const y = standY(c, p);
  const isl = ipIsland;
  const x = Math.max(isl.x - 24, Math.min(isl.right + 24, c.x));
  setPose(c, "idle", p);
  const pts = [[c.x, c.y]];
  if (Math.abs(c.y - y) > 2 || Math.abs(c.x - x) > 2) pts.push([x, y]);
  if (pts.length > 1) movePath(c, pts, 40, p); else place(c, x, y);
  // occasional little bob while sitting
  const bob = kf("transform.translation.y", [0, -1.5, 0], 1.8, { repeat: true });
  try { c.iv.layer().addAnimation_forKey_(bob, "ip.bob"); } catch (e) {}
  c.beh = "idle";
}
function behPeek(c, p) {
  const isl = ipIsland, s = half(c, p);
  setAnchor(c, false);
  const x = rnd(isl.x + 16, isl.right - 16);
  const hidden = isl.y + isl.h * 0.35;       // tucked up behind/inside the island area
  const shown = isl.bottom + s * 0.55;       // head and paws out under the edge
  setPose(c, "hang", p);
  movePath(c, [[c.x, c.y], [x, hidden], [x, shown], [x, shown], [x, hidden], [x, hidden]], 45, p, { repeat: true });
  c.beh = "peek";
}
function behChase(a, b, p) {
  // a runs along under the island, b follows the same route
  setAnchor(a, false); setAnchor(b, false);
  const isl = ipIsland;
  const y = standY(a, p);
  const x0 = isl.x - 40, x1 = isl.right + 40;
  const route = [[x0, y], [x1, y]];
  setFace(a, 1, p); setFace(b, 1, p);
  setPose(a, "walk1", p, ["walk1", "jump", "walk2"]);
  setPose(b, "walk1", p, ["walk1", "walk2"]);
  place(a, x0, y); place(b, x0 - 26, y);
  movePath(a, route, 60, p, { repeat: true, autoreverse: true });
  movePath(b, [[x0 - 26, y], [x1 - 26, y]], 60, p, { repeat: true, autoreverse: true });
  a.beh = "chase"; b.beh = "chased";
}

// ---- roam behaviours (only when "Roam whole screen" is on, and only on the home screen) ----
function behDropToIcon(c, p, icons) {
  const grid = icons.filter(i => !i.dock);
  if (!grid.length) return false;
  const t = pick(grid);
  setAnchor(c, false);
  const s = half(c, p);
  const land = t.top + s - 2;
  setPose(c, "jump", p);
  setFace(c, t.cx >= c.x ? 1 : -1, p);
  const pts = [[c.x, c.y]];
  // fall from the island, then hop onto the icon
  pts.push(...arc(c.x, c.y, t.cx, land, -0, 6).slice(1));
  pts.push(...arc(t.cx, land, t.cx, land, 10, 4).slice(1));
  movePath(c, pts, 150, p);
  c.beh = "onIcon";
  after(1.2, () => { if (!ipPaused && c.beh === "onIcon") setPose(c, "idle", P()); });
  return true;
}
function behHopIcons(c, p, icons) {
  const grid = icons.filter(i => !i.dock);
  if (grid.length < 2) return false;
  setAnchor(c, false);
  const s = half(c, p);
  let cur = [c.x, c.y];
  const pts = [cur];
  let last = null;
  for (let k = 0; k < 4; k++) {
    let t = pick(grid); if (t === last && grid.length > 1) t = pick(grid);
    last = t;
    const to = [t.cx, t.top + s - 2];
    pts.push(...arc(cur[0], cur[1], to[0], to[1], 26, 6).slice(1));
    pts.push(to, to);
    cur = to;
  }
  setPose(c, "jump", p, ["jump", "walk1"]);
  setFace(c, cur[0] >= c.x ? 1 : -1, p);
  movePath(c, pts, 80, p, { calc: "linear" });
  c.beh = "hop";
  return true;
}
function behDockWalk(c, p, icons) {
  const dock = icons.filter(i => i.dock);
  const [W, H] = screenSize();
  const isl = ipIsland, s = half(c, p);
  const dockTop = dock.length ? Math.min(...dock.map(i => i.top)) : H - 110;
  const y = dockTop + s - 2;
  setAnchor(c, false);
  const left = 40, right = W - 40;
  const side = c.x < W / 2 ? left : right;
  const climbX = side < W / 2 ? isl.x - 20 : isl.right + 20;
  const pts = [[c.x, c.y]];
  if (c.beh !== "dock") {
    // go down along the screen edge to the dock
    pts.push([side, Math.max(c.y, isl.bottom + 80)], [side, y]);
  }
  pts.push([side < W / 2 ? right : left, y], [climbX, y]);
  // climb back up the edge to the island
  pts.push([climbX, isl.bottom + 90], [climbX, standY(c, p)]);
  setPose(c, "walk1", p, ["walk1", "walk2"]);
  setFace(c, 1, p);
  movePath(c, pts, 70, p);
  c.beh = "dock";
  return true;
}
function behRoamRun(c, p) {
  const [W, H] = screenSize();
  setAnchor(c, false);
  const s = half(c, p);
  const pts = [[c.x, c.y]];
  let x = c.x, y = c.y;
  for (let k = 0; k < 3; k++) {
    x = rnd(30, W - 30); y = rnd(ipIsland.bottom + 60, H - 140);
    pts.push([x, y]);
  }
  setPose(c, "walk1", p, ["walk1", "walk2"]);
  setFace(c, pts[1][0] >= c.x ? 1 : -1, p);
  movePath(c, pts, 75, p);
  c.beh = "run";
  return true;
}

// ---------------- visibility / power ----------------
function lowPower() {
  try { return !!cls("NSProcessInfo").processInfo().isLowPowerModeEnabled(); } catch (e) { return false; }
}
function pollSystem() {
  try {
    const B = cls("SBBacklightController");
    const b = B ? (B.sharedInstanceIfExists ? B.sharedInstanceIfExists() : B.sharedInstance()) : null;
    if (b) ipScreenOff = !!b.screenIsOff();
  } catch (e) {}
  try {
    const L = cls("SBLockScreenManager");
    const m = L ? (L.sharedInstanceIfExists ? L.sharedInstanceIfExists() : L.sharedInstance()) : null;
    if (m) ipLocked = !!m.isUILocked();
  } catch (e) {}
}
function shouldShow(p) {
  pollSystem();
  if (!ipActive || !p.enabled) return false;
  if (p.batterySaver && (ipScreenOff || lowPower())) return false;
  if (ipScreenOff) return false;
  if (ipLocked) return p.onLock;
  if (ipInApp) return p.onApps;
  return p.onHome;
}

function stopTimer() { ipGen++; if (ipTimerStop) { try { ipTimerStop(); } catch (e) {} ipTimerStop = null; } }

function pauseAll() {
  stopTimer();
  for (const c of ipChars) {
    clearAnims(c);
    try { c.iv.layer().removeAllAnimations(); c.iv.stopAnimating(); } catch (e) {}
    try { c.zz.setHidden_(true); } catch (e) {}
  }
  if (ipWin) { try { ipWin.setHidden_(true); } catch (e) {} }
  ipPaused = true;
}

function scheduleNext(gen) {
  const wait = rnd(4, 10);
  after(wait, () => { if (gen !== ipGen || ipPaused) return; try { step(); } catch (e) { log("IslandPets: step", e); } scheduleNext(gen); });
}

function step() {
  const p = P();
  if (!shouldShow(p)) { pauseAll(); if (ipActive && p.enabled) watchResume(); return; }
  ipIsland = islandRect(p);
  for (const c of ipChars) {
    readPos(c);
    clearAnims(c);
    try { c.iv.layer().removeAllAnimations(); } catch (e) {}
    try { c.zz.setHidden_(true); } catch (e) {}
    if (c.anchorTop) { setAnchor(c, false); }
    try { c.view.setTransform_([p.size * c.face, 0, 0, p.size, 0, 0]); } catch (e) {}
  }
  const roam = p.roam && !ipLocked && !ipInApp;
  const icons = roam ? homeIcons() : [];
  const n = ipChars.length;
  const busy = {};
  if (n >= 2 && Math.random() < 0.3) {
    behChase(ipChars[0], ipChars[1], p);
    busy[0] = busy[1] = true;
  }
  for (let i = 0; i < n; i++) {
    if (busy[i]) continue;
    const c = ipChars[i];
    const choices = ["hang", "walk", "jump", "sleep", "idle", "peek"];
    if (roam) {
      if (c.beh === "onIcon" || c.beh === "hop" || c.beh === "run") choices.push("hop", "hop", "dock", "run");
      else if (c.beh === "dock") choices.push("idle");
      else choices.push("drop", "dock", "run");
    } else if (c.beh === "onIcon" || c.beh === "hop" || c.beh === "run" || c.beh === "dock") {
      choices.push("idle");
    }
    let b = pick(choices);
    if (b === "drop" && !behDropToIcon(c, p, icons)) b = "jump";
    if (b === "hop" && !behHopIcons(c, p, icons)) b = "walk";
    if (b === "dock" && !behDockWalk(c, p, icons)) b = "walk";
    if (b === "run") behRoamRun(c, p);
    else if (b === "hang") behHang(c, p);
    else if (b === "walk") behWalk(c, p);
    else if (b === "jump") behJump(c, p);
    else if (b === "sleep") behSleep(c, p);
    else if (b === "peek") behPeek(c, p);
    else if (b === "idle") behIdle(c, p);
  }
}

function refresh() {
  const p = P();
  if (!shouldShow(p)) { pauseAll(); if (!p.enabled || !ipActive) destroyWindow(); return; }
  if (!ensureWindow()) return;
  try { ipWin.setHidden_(false); } catch (e) {}
  ipIsland = islandRect(p);
  const sig = [p.character, p.count, p.size].join("|");
  if (sig !== ipSig) { ipSig = sig; for (const c of ipChars) { try { c.view.removeFromSuperview(); } catch (e) {} } ipChars = []; }
  applyKinds(p);
  const wasPaused = ipPaused;
  ipPaused = false;
  if (wasPaused || !ipTimerStop) {
    stopTimer();
    const gen = ipGen;
    try { step(); } catch (e) { log("IslandPets: step", e); }
    scheduleNext(gen);
    // battery saver needs a slow check for Low Power Mode changes (no notification without blocks)
    watchPower(gen);
  } else {
    try { step(); } catch (e) { log("IslandPets: step", e); }
  }
}
function watchPower(gen) {
  after(15, () => {
    if (gen !== ipGen) return;
    const p = P();
    if (!shouldShow(p)) { pauseAll(); if (ipActive && p.enabled) watchResume(); return; }
    watchPower(gen);
  });
}
function watchResume() {
  after(15, () => {
    const p = P();
    if (!ipPaused) return;
    if (shouldShow(p)) { refresh(); return; }
    if (ipActive && p.enabled) watchResume();
  });
}

// ---------------- events ----------------
function hookSafe(c, sel, fn) {
  try { if (!cls(c)) return false; return hook(c, sel, fn) !== false; } catch (e) { return false; }
}
function installHooks() {
  // lock / unlock
  hookSafe("SBLockScreenManager", "lockUIFromSource:withOptions:", (self, orig, a, b) => { const r = orig(a, b); ipLocked = true; later(); return r; });
  hookSafe("SBLockScreenManager", "unlockUIFromSource:withOptions:", (self, orig, a, b) => { const r = orig(a, b); ipLocked = false; later(); return r; });
  // apps: home screen icon controller disappears when an app opens
  hookSafe("SBIconController", "viewDidDisappear:", (self, orig, a) => { const r = orig(a); ipInApp = true; later(); return r; });
  hookSafe("SBIconController", "viewDidAppear:", (self, orig, a) => { const r = orig(a); ipInApp = false; later(); return r; });
}
let ipLaterPending = false;
function later() {
  if (ipLaterPending) return;
  ipLaterPending = true;
  after(0.4, () => { ipLaterPending = false; try { refresh(); } catch (e) { log("IslandPets: refresh", e); } });
}

installHooks();
onPrefs(() => { ipSig = ""; later(); });
onSwitch(on => { ipActive = on; later(); });
after(2.0, () => { try { refresh(); } catch (e) { log("IslandPets: start", e); } });
